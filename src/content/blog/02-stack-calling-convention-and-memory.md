---
title: "Part 2: Process Memory, Stack Frames & Calling Conventions"
titleVi: "Phần 2: Bộ nhớ Tiến trình, Stack Frame và Calling Conventions"
description: "Step-by-step trace of x86 32-bit virtual memory layout, Little-Endian storage, nested Stack Frames, Frame Pointer chains, and cdecl/stdcall/fastcall/__usercall conventions."
descriptionVi: "Mô phỏng chi tiết cách tiến trình x86 32-bit tổ chức bộ nhớ, lưu dữ liệu theo chuẩn Little-Endian và vận hành Stack qua từng lệnh gọi hàm."
pubDate: 2026-12-16T04:00:00
lang: vi
category: REVERSE_ENG // MEMORY_ABI
tags:
  - stack-frame
  - calling-convention
  - little-endian
  - memory-layout
draft: false
---

Tài liệu này mô phỏng chi tiết cách tiến trình **x86 32-bit** tổ chức bộ nhớ, lưu dữ liệu theo chuẩn Little-Endian và vận hành Stack qua từng lệnh gọi hàm trên cả ELF32 (Linux) và PE32 (Windows).

---

## 1. Bố cục Bộ nhớ Tiến trình (Process Memory Layout)

Khi một tệp thực thi (`ELF32` hoặc `PE32`) được hệ điều hành nạp vào RAM, không gian địa chỉ ảo 32-bit (`0x00000000` đến `0xFFFFFFFF`) được chia thành các phân vùng có vai trò và quyền truy cập khác nhau:

```text
Địa chỉ cao (ví dụ 0xFFFFxxxx / 0x0019xxxx)
+-----------------------------------------------------------------------+
|  Kernel Space (hệ điều hành, user-space không truy cập trực tiếp)     |
+-----------------------------------------------------------------------+
|  STACK (RW)                                                           |
|    Lưu tham số truyền vào hàm, Return Address, Saved EBP, biến cục bộ |
|       |                                                               |
|       v   (Mọc từ địa chỉ CAO xuống địa chỉ THẤP khi push / sub esp)  |
|                                                                       |
|  ... (vùng trống chưa cấp phát) ...                                   |
|                                                                       |
|       ^   (Mọc từ địa chỉ THẤP lên địa chỉ CAO khi malloc)            |
|       |                                                               |
|  HEAP (RW)                                                            |
|    Vùng cấp phát động (malloc/calloc/free)                            |
+-----------------------------------------------------------------------+
|  .bss (RW)     : Biến toàn cục chưa khởi tạo (ví dụ tree_root)        |
|  .data (RW)    : Biến toàn cục đã khởi tạo                            |
|  .rdata / .rodata (R) : Chuỗi hằng, Jump Table, hằng số chỉ đọc       |
|  .text (RX)    : Mã máy thực thi (main, hàm chương trình, PLT)        |
+-----------------------------------------------------------------------+
Địa chỉ thấp (ví dụ 0x08048000 ở ELF32 hoặc 0x00400000 ở PE32 không PIE/ASLR)
```

Bảng đối chiếu phân vùng thực tế giữa một mẫu **PE32** (`UniKeyNT.exe`, `ImageBase = 0x00400000`) và **ELF32** không PIE (`buffer1`):

| Phân vùng | Ví dụ trong `UniKeyNT.exe` (PE32) | Ví dụ trong `buffer1` (ELF32) | Quyền |
|---|---|---|---|
| `.text` | `0x00401000` (`_WinMain@16`, `phase_1`..`secret_phase`) | `0x080483a0` (`_start`, `get_shell`, `buf_overflow`, `main`) | R, X |
| `.rdata` / `.rodata` | `0x0043a000` (chuỗi thông báo, Jump Table `0x0043bffc`) | `0x080485c8` (`"Yay! You've called..."`, `"/bin/sh"`) | R |
| `.data` | `0x00436000` (biến toàn cục có giá trị sẵn) | `0x0804a020` | R, W |
| `.bss` | `0x0044c000` (`tree_root` tại `0x00462f88`, `node_head` tại `0x00462f8c`) | `0x0804a028` | R, W |
| `.rsrc` | `0x00469000` (icon, giao diện, `UKHook35.dll` tại `RT_RCDATA #150`) | (không có trong ELF) | R |

---

## 2. Thứ tự Byte Little-Endian trên RAM và Stack

Kiến trúc x86 lưu số nguyên nhiều byte theo chuẩn **Little-Endian**: byte có trọng số thấp nhất (LSB) nằm ở địa chỉ nhỏ nhất, byte trọng số cao nhất (MSB) nằm ở địa chỉ lớn nhất.

Ví dụ với số nguyên 32-bit `0xDEADBEEF` lưu tại địa chỉ `0x0019ff10` (hoặc giá trị địa chỉ hàm `0x0804849b` trong `buffer1`):

```text
Giá trị 32-bit: 0xDEADBEEF (MSB = DE, LSB = EF)

Địa chỉ tăng dần ->  0x10     0x11     0x12     0x13
                    +--------+--------+--------+--------+
Byte trong RAM:     |  0xEF  |  0xBE  |  0xAD  |  0xDE  |
                    +--------+--------+--------+--------+
Trong Python/payload: b"\xef\xbe\xad\xde"
```

Tương tự với số 16-bit (`WORD`) `0x07EA` (`2026`):
- Byte thấp `0xEA` nằm ở địa chỉ nhỏ hơn, byte cao `0x07` nằm ở địa chỉ lớn hơn → `b"\xea\x07"`.
- Chuỗi ký tự (`char[]`) luôn lưu **thuận** từng byte từ địa chỉ thấp đến địa chỉ cao (ví dụ `"abcd"` là `0x61, 0x62, 0x63, 0x64, 0x00`).

---

## 3. Mô phỏng Stack Frame hoạt động qua chuỗi gọi hàm

Để thấy rõ sự thay đổi của `ESP`, `EBP`, `EIP` và các ô nhớ 4 byte trên Stack, xét kịch bản hàm `caller` gọi `calc(int a, int b)` theo chuẩn `cdecl`:

```c
int helper(int x) {
    return x + 1;
}

int calc(int a, int b) {
    char buf[8];
    int sum = a + b;
    return helper(sum);
}

void caller() {
    int r = calc(10, 20);   // giả sử lệnh kế tiếp sau call calc có địa chỉ 0x08048600
}
```

Giả sử trước khi gọi `calc(10, 20)`, hàm `caller` có `EBP = 0x1000` và `ESP = 0x0FC0`.

### Sơ đồ tổng quan luồng gọi và trả về

```mermaid
sequenceDiagram
    participant Caller as caller() [EBP=0x1000]
    participant Stack as Stack Memory
    participant Calc as calc(10, 20)
    participant Helper as helper(30)

    Caller->>Stack: push 20 ; push 10 (đẩy đối số ngược)
    Caller->>Stack: call calc (push RetAddr=0x08048600, nhảy EIP)
    Calc->>Stack: push ebp (lưu 0x1000) ; mov ebp, esp ; sub esp, 0x10
    Note over Calc,Stack: Frame calc: [ebp+8]=10, [ebp+12]=20, [ebp-4]=sum, [ebp-12]=buf
    Calc->>Stack: push sum (30) ; call helper (push RetAddr_2)
    Helper->>Stack: push ebp (lưu EBP_calc) ; mov ebp, esp
    Helper-->>Calc: eax = 31 ; leave ; ret (về RetAddr_2)
    Calc-->>Caller: eax = 31 ; leave ; ret (về 0x08048600)
    Caller->>Stack: add esp, 8 (dọn 2 đối số 10 và 20)
```

### Mô phỏng chi tiết từng bước trên từng ô nhớ Stack

#### Bước 1: `caller` đẩy tham số và thực hiện `call calc`
- `push 20` (đối số thứ 2): `ESP = 0x0FBC`, `[0x0FBC] = 20`.
- `push 10` (đối số thứ 1): `ESP = 0x0FB8`, `[0x0FB8] = 10`.
- `call calc`: CPU đẩy địa chỉ lệnh kế tiếp của `caller` (`0x08048600`) vào Stack (`ESP = 0x0FB4`), rồi gán `EIP = calc`.

```text
Địa chỉ      Nội dung              Ghi chú tại thời điểm ngay đầu hàm calc
0x0FBC  |  0x00000014 (20)    |  Tham số 2 (b)
0x0FB8  |  0x0000000A (10)    |  Tham số 1 (a)
0x0FB4  |  0x08048600         |  Return Address (về caller)   <-- ESP (0x0FB4)
                                                               <-- EBP vẫn đang là 0x1000
```

#### Bước 2: Prologue của `calc` (`push ebp; mov ebp, esp; sub esp, 0x10`)
1. `push ebp`: lưu `EBP` cũ (`0x1000`) xuống `0x0FB0`, `ESP = 0x0FB0`.
2. `mov ebp, esp`: cố định mốc đáy frame của `calc` tại `EBP = 0x0FB0`. Từ đây, tham số luôn ở `[ebp + ...]` và biến cục bộ luôn ở `[ebp - ...]`.
3. `sub esp, 0x10`: hạ `ESP` xuống `0x0FA0` để cấp 16 byte cho `sum` (`[ebp-4]`) và `buf[8]` (`[ebp-12]`..`[ebp-5]`).

```text
Địa chỉ     Offset theo EBP   Nội dung
0x0FBC  |   [ebp + 0x0C]   |  20 (b)
0x0FB8  |   [ebp + 0x08]   |  10 (a)
0x0FB4  |   [ebp + 0x04]   |  0x08048600 (Return Address)
0x0FB0  |   [ebp + 0x00]   |  0x00001000 (Saved EBP của caller)  <-- EBP = 0x0FB0
0x0FAC  |   [ebp - 0x04]   |  sum = 30 (sau lệnh cộng a + b)
0x0FA8  |   [ebp - 0x08]   |  buf[4..7]
0x0FA4  |   [ebp - 0x0C]   |  buf[0..3]
0x0FA0  |   [ebp - 0x10]   |  (căn chỉnh / trống)                 <-- ESP = 0x0FA0
```

> **Chú ý chiều ghi dữ liệu:** Nếu nhập chuỗi vào `buf` (bắt đầu tại `0x0FA4`), byte thứ 0 ghi vào `0x0FA4`, byte thứ 1 vào `0x0FA5`, tăng dần về phía `0x0FB0` (`Saved EBP`) và `0x0FB4` (`Return Address`). Đây là cơ chế trực tiếp dẫn tới lỗi tràn bộ đệm nếu không giới hạn độ dài ghi.

#### Bước 3: `calc` gọi lồng `helper(sum)` và tạo Frame Pointer Chain
`calc` thực hiện `push 30` (`ESP = 0x0F9C`) và `call helper` (`ESP = 0x0F98`, giả sử địa chỉ trả về trong `calc` là `0x08048550`). Sau khi `helper` chạy `push ebp; mov ebp, esp`, Stack chứa hai mắt xích `EBP` liên tiếp:

```text
0x0FB0  |  [EBP_calc]   : 0x00001000 (EBP_caller)
  ...
0x0F9C  |  [EBP_helper + 8] : 30 (sum)
0x0F98  |  [EBP_helper + 4] : 0x08048550 (Return Address về calc)
0x0F94  |  [EBP_helper + 0] : 0x00000FB0 (Saved EBP = EBP_calc)  <-- EBP = 0x0F94
```

Chuỗi con trỏ `EBP_helper (0x0F94) -> 0x0FB0 -> 0x1000` gọi là **Frame Pointer Chain**. Trình gỡ lỗi (`x32dbg`, `GDB`) đi dọc theo chuỗi này và đọc từng ô `[ebp+4]` tương ứng để dựng danh sách **Call Stack** (`helper -> calc -> caller`). Ví dụ khi `verify_license_key` gọi `phase_4` (`0x00412739`) và `phase_4` đệ quy 6 tầng `func4`, chuỗi `Saved EBP` liên kết ngược từ `func4` qua `phase_4` về `verify_license_key`.

#### Bước 4: Epilogue (`leave; ret`) thu hồi frame và quay về
Khi `helper` hoàn tất (`eax = 31`), CPU thực thi `leave` rồi `ret`:
- `leave` tương đương chính xác 2 lệnh:
  1. `mov esp, ebp`: kéo `ESP` về đúng vị trí `Saved EBP`, giải phóng toàn bộ biến cục bộ của hàm hiện tại chỉ trong 1 lệnh.
  2. `pop ebp`: lấy `Saved EBP` khôi phục lại thanh ghi `EBP` cho hàm cha, đồng thời `ESP` tăng lên trỏ thẳng vào `Return Address`.
- `ret` tương đương `pop eip`: lấy `Return Address` từ đỉnh Stack nạp vào `EIP` để quay về hàm cha (và `ESP` tăng thêm 4).

Cuối cùng tại `caller`, vì dùng quy ước `cdecl`, `caller` chạy `add esp, 8` để dọn 2 tham số (`10` và `20`), trả `ESP` về nguyên trạng `0x0FC0` ban đầu.

---

## 4. Calling Conventions trên x86 32-bit

Calling convention quy định vị trí truyền tham số, cách trả kết quả và bên nào (`caller` hay `callee`) chịu trách nhiệm thu hồi tham số trên Stack:

| Quy ước | Truyền tham số | Bên dọn tham số Stack | Đặc điểm nhận dạng trong Disassembly | Gặp ở đâu |
|---|---|---|---|---|
| `cdecl` | Đẩy lên Stack từ phải sang trái (`push argN ... push arg1`) | **Caller** (`add esp, 4*N` ngay sau `call`) | Sau `call func` luôn thấy `add esp, 0x10` hoặc ghi đè `[esp]`, `[esp+4]` | GCC Linux, hàm C chuẩn (`printf`, `sscanf`) |
| `stdcall` | Đẩy lên Stack từ phải sang trái | **Callee** (`ret N` ở cuối hàm con) | Cuối hàm thấy `retn 10h`; tên hàm hay có hậu tố `@16` | Win32 API, `_WinMain@16` |
| `fastcall` | 2 tham số đầu qua `ECX`, `EDX`; phần còn lại qua Stack | **Callee** (`ret N`) | Thấy nạp `ecx`, `edx` trước `call` | Thư viện Windows tối ưu tốc độ |
| `__usercall` (tùy biến trình biên dịch) | Dùng thanh ghi tùy ý (MinGW hay tối ưu `EAX`, `EDX` cho hàm `static`) | Tùy hàm | Hàm nội bộ đọc trực tiếp `eax`, `edx` không qua `push` (khi `F5` Hex-Rays dễ bị nhầm tham số giả) | `ukl_strlen`, `ukl_strings_not_equal`, `read_six_dashed` (`UniKeyNT.exe`) |

---

## 5. So sánh Stack, Heap và Vùng dữ liệu tĩnh

| Tiêu chí | Stack | Heap | `.data` / `.bss` |
|---|---|---|---|
| Thời điểm cấp phát | Tự động khi vào hàm (`sub esp, N`) | Chủ động lúc chạy (`malloc`, `calloc`, `HeapAlloc`) | Cố định lúc biên dịch và nạp chương trình |
| Giải phóng | Tự động khi rời hàm (`leave` / `add esp, N`) | Chủ động gọi `free()` | Tồn tại suốt vòng đời tiến trình |
| Địa chỉ | Thay đổi theo tầng gọi hàm (và ASLR nếu bật) | Động trên vùng Heap; chỉ con trỏ gốc (như `node_head` ở `0x00462f8c`) nằm ở `.bss` | Cố định nếu tắt PIE/ASLR |
| Ví dụ thực tế | `buf[25]` tại `[ebp-0x27]` (`buffer1`); mảng `a[6]` | 6 nút `bomb_node` (12 byte/nút qua `malloc(0xc)`) và 15 nút BST `tnode` | `tree_root` (`0x00462f88`), `g_state` (`0x004630a0`); biến tĩnh `input`, `sum` |
