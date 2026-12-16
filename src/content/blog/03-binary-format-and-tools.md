---
title: "Part 3: Executable Formats (ELF32/PE32) & Analysis Toolkit"
titleVi: "Phần 3: Định dạng Tệp Thực thi (ELF32/PE32) và Công cụ Phân tích"
description: "Reference for ELF32 and PE32 headers, VA/RVA/Raw File Offset conversion, binary protections (NX, Canary, ASLR/PIE, RELRO), and CLI/IDA/Ghidra/x32dbg/GDB workflows."
descriptionVi: "Hệ thống hóa cấu trúc tệp nhị phân ELF32 và PE32, cách quy đổi VA/RVA/Raw Offset, các cờ bảo vệ nhị phân cùng cẩm nang tra cứu CLI, IDA Pro, Ghidra, x32dbg và GDB."
pubDate: 2026-12-16T03:00:00
lang: vi
category: REVERSE_ENG // BINARY_FMT
tags:
  - elf32
  - pe32
  - ida-pro
  - x32dbg
  - gdb
draft: false
---

Tài liệu này hệ thống hóa cấu trúc tệp nhị phân **ELF32 (Linux)** và **PE32 (Windows)**, cách quy đổi địa chỉ giữa tệp trên đĩa và bộ nhớ ảo, các cờ bảo vệ nhị phân, cùng bảng tra cứu lệnh sử dụng cho CLI, IDA Pro, Ghidra, `x32dbg` và `GDB`.

---

## 1. Cấu trúc Tệp Thực thi: ELF32 và PE32

```mermaid
flowchart TB
    subgraph ELF32["ELF32 (Linux Binary)"]
        EH["ELF Header<br/>(Entry Point, Machine i386)"]
        PH["Program Headers<br/>(LOAD R E, LOAD RW, GNU_STACK)"]
        ESEC["Sections<br/>.init .plt .text .rodata .data .bss .got.plt"]
    end

    subgraph PE32["PE32 (Windows Executable)"]
        DH["DOS Header + PE Header<br/>(Magic 0x010b, ImageBase 0x00400000)"]
        DD["Data Directories<br/>(.edata, .idata / IAT, .rsrc)"]
        PSEC["Sections<br/>.text .data .rdata .bss .rsrc"]
    end
```

### 1.1. Bảng đối chiếu ELF32 và PE32

| Khái niệm | ELF32 (Linux) | PE32 (Windows) |
|---|---|---|
| Dạng tệp trong `file` / Header | `ELF 32-bit LSB executable, Intel i386` | `PE32 executable (GUI) Intel 80386`, `Magic = 010b` (khác `020b` của PE32+ 64-bit) |
| Địa chỉ nạp mặc định | Thường `0x08048000` (nếu không bật PIE) | `ImageBase` trong Optional Header (mặc định `.exe` là `0x00400000`) |
| Điểm vào thực thi | `_start` → `__libc_start_main` → `main` | `AddressOfEntryPoint` → CRT startup → `main` hoặc `_WinMain@16` |
| Liên kết thư viện ngoài | `.plt` (trampoline) + `.got.plt` (Global Offset Table) | `.idata` / Import Address Table (IAT) |
| Tài nguyên nhúng | Không có section riêng chuẩn hóa | `.rsrc` (`RT_ICON`, `RT_DIALOG`, `RT_RCDATA`) |
| Kiểm tra ASLR | Cờ PIE (`ELF file type = DYN` vs `EXEC`) | `DllCharacteristics`: có bit `DYNAMIC_BASE (0x0040)` hay không |

### 1.2. Quy đổi địa chỉ: VA, RVA và Raw File Offset

Khi phân tích file trên đĩa bằng Python (đọc byte trực tiếp từ `.exe` hoặc ELF) và đối chiếu với địa chỉ trong IDA/debugger:

```text
VA (Virtual Address) = ImageBase + RVA (Relative Virtual Address)
Raw File Offset      = (VA - Section_VA) + Section_RawOffset
```

Ví dụ minh họa trên mẫu PE32 `UniKeyNT.exe`:
- Section `.rdata` có `VA = 0x0043a000` và `RawOffset = 0x38a00`.
- Jump Table ở `VA = 0x0043bffc` → vị trí byte trong file `UniKeyNT.exe` là `0x0043bffc - 0x0043a000 + 0x38a00 = 0x3a9fc`.
- Khi `DYNAMIC_BASE = 0` (tắt ASLR) và không có PIE (`ELF EXEC`), `VA` trong IDA/`objdump` khớp 100% với địa chỉ thực tế khi debug trong `x32dbg` hoặc `GDB`.

### 1.3. Các cơ chế bảo vệ tệp nhị phân

| Cơ chế | Tác dụng | Cách nhận biết nhanh |
|---|---|---|
| **NX / DEP** | Đánh dấu Stack/Heap không có quyền thực thi (`X`), chặn chạy shellcode trên Stack. | ELF: `readelf -lW` thấy `GNU_STACK` là `RW` (thiếu `E`). PE: `DllCharacteristics` có `NX_COMPAT (0x0100)`. |
| **Stack Canary** | Chèn giá trị ngẫu nhiên giữa biến cục bộ và `Saved EBP`, kiểm tra trước khi `ret`. | Linux ELF: đọc `gs:0x14` (32-bit) / `fs:0x28` (64-bit) và gọi `__stack_chk_fail`. Windows MSVC: dùng `__security_cookie`. |
| **ASLR / PIE** | Ngẫu nhiên hóa địa chỉ nền của code/stack/heap mỗi lần chạy. | ELF: `readelf -h` thấy `Type: EXEC` (tắt PIE) hoặc `DYN` (bật PIE). PE: cờ `DYNAMIC_BASE`. |
| **RELRO** | Khóa bảng `.got` thành chỉ đọc sau khi nạp hàm động. | ELF: `readelf -lW` có `GNU_RELRO`; Partial RELRO vẫn để `.got.plt` ở quyền `RW`. |

---

## 2. Bộ công cụ dòng lệnh (Shell / CLI)

Quy trình khảo sát nhanh một tệp thực thi trước khi mở giao diện GUI:

| Lệnh | Mục đích | Ví dụ tham khảo |
|---|---|---|
| `file <bin>` | Xác định kiến trúc (32/64-bit), liên kết động/tĩnh, stripped hay chưa | `file buffer1` → `ELF 32-bit LSB executable... not stripped` |
| `sha256sum <bin>` | Kiểm tra tính toàn vẹn tệp trước khi phân tích | Đối chiếu với tệp `SHA256SUMS.txt` đi kèm mẫu |
| `strings -n 6 <bin>` | Trích xuất chuỗi ASCII (`-e l` để đọc UTF-16LE trên Windows) | Tìm thông báo lỗi, chuỗi mẫu `sscanf`, mật khẩu cứng |
| `nm -n <elf>` | Liệt kê bảng ký hiệu (tên hàm, biến toàn cục) sắp theo địa chỉ | `nm -n buffer1` → thấy `get_shell`, `buf_overflow` |
| `readelf -lW <elf>` | Xem Segment (LOAD, `GNU_STACK`, `GNU_RELRO`), kiểm tra NX & PIE | Kiểm tra quyền `RW` của `GNU_STACK` trên `buffer1` |
| `readelf -S <elf>` | Xem bảng Section (`.text`, `.rodata`, `.data`, `.bss`), kích thước & offset | Lấy `Off` và `Addr` của `.rodata` |
| `objdump -p <pe>` | Đọc PE Header: `Magic`, `ImageBase`, `DllCharacteristics`, Data Directories | `objdump -p UniKeyNT.exe` |
| `objdump -t <bin>` | Liệt kê symbol table (dùng được cho cả ELF và PE không strip) | `objdump -t UniKeyNT.exe \| grep -E "phase_\|fun7\|tree_root"` |
| `objdump -d -M intel <bin>` | Disassemble mã máy sang Assembly chuẩn Intel | `objdump -d -M intel buffer1` |
| `objdump -s -j .rodata <bin>` | Dump nội dung hex + ASCII của một section cụ thể | `objdump -s -j .rodata simple-buffer` |

---

## 3. Phân tích tĩnh: IDA Pro và Ghidra

### 3.1. Phím tắt và thao tác cốt lõi trong IDA Pro

| Phím / Thao tác | Tác dụng & Ngữ cảnh sử dụng |
|---|---|
| `Shift + F12` | Mở **Strings window**, dùng `Ctrl + F` tìm chuỗi mồi (`exploded`, `Congrats!`, `%d`) rồi bấm `X` để tìm nơi sử dụng. |
| `Shift + F3` | Mở cửa sổ **Functions** để tìm nhanh hàm mục tiêu (`phase_1`, `userpass`, `buf_overflow`). |
| `F5` | **Decompile** hàm hiện tại sang mã giả C (Hex-Rays) để nắm luồng logic tổng thể nhanh hơn đọc ASM thuần. |
| `Tab` | Đồng bộ qua lại đúng tại dòng đang đứng giữa **Pseudocode (C)** và **IDA View (ASM)**. |
| `Space` | Chuyển đổi qua lại giữa **Graph View** (thấy rõ nhánh `if/else`, vòng lặp) và **Linear View**. |
| `X` | **Jump to Xrefs** — xem tất cả hàm/lệnh đang gọi tới hàm hoặc truy cập tới biến/chuỗi đang chọn. |
| `G` | Nhảy trực tiếp tới một địa chỉ (ví dụ `0x0043BFE1`) hoặc tên hàm. |
| `A` | Ép vùng byte rời (`db 35h, 37h...`) tại con trỏ thành **chuỗi ASCII**. |
| `D` | Đổi kích thước hiển thị vùng dữ liệu: `db` (1 byte) → `dw` (2 byte) → `dd` (4 byte), dùng khi đọc mảng `int[16]` hoặc Jump Table. |
| `N` / `Y` / `H` | `N`: Đổi tên biến/hàm; `Y`: Sửa kiểu dữ liệu hoặc chữ ký hàm; `H`: Chuyển đổi cơ số Hex ↔ Decimal. |

### 3.2. Xử lý lỗi Decompiler hiển thị tham số giả (`__usercall`)

Một số hàm nội bộ trong PE32 tối ưu bằng MinGW như `ukl_strlen` hoặc `ukl_strings_not_equal` nhận đối số qua thanh ghi `EAX`, `EDX` thay vì Stack, khiến `F5` sinh biến giả (`v5`, `v6`, `v7`). Hai cách xử lý:
1. **Kiểm tra nhanh:** Đặt con trỏ ở dòng gọi hàm trong Pseudocode, bấm `Tab` để xem trực tiếp các lệnh `mov eax, ...` / `mov edx, ...` ngay phía trên `call`.
2. **Sửa chữ ký hàm:** Mở hàm con, bấm `Y` và khai báo rõ quy ước `__usercall` kèm vị trí thanh ghi:
   ```c
   int __usercall ukl_strings_not_equal@<eax>(const char *@<eax>, const char *@<edx>)
   ```
   Sau đó quay về hàm cha (`Esc`) và bấm `F5` lại để Hex-Rays cập nhật tham số thật.

### 3.3. Lưu ý khi dùng Ghidra

- Ghidra tự động ánh xạ PE/ELF theo `ImageBase`, cho phép chuyển đổi giữa **Listing (ASM)** và **Decompiler (C)** cùng cửa sổ **Defined Strings** (`Window -> Defined Strings`).
- Lưu ý đồng nhất hiển thị địa chỉ: kiểm tra `ImageBase` trước khi đối chiếu với debugger động (`x32dbg` / `GDB`).

---

## 4. Phân tích động: x32dbg (Windows) và GDB (Linux)

### 4.1. Quy trình chuẩn trên x32dbg (cho PE32)

Với tệp PE32 (`Magic = 010b`), sử dụng **`x32dbg.exe`** (không dùng `x64dbg.exe`).

| Lệnh / Phím | Tác dụng |
|---|---|
| `bp <tên_hàm \| địa_chỉ>` | Đặt Breakpoint tại đầu hàm (ví dụ `bp explode_bomb`, `bp phase_1`). |
| `F9` | **Run** — chạy tiếp cho tới khi chạm Breakpoint kế tiếp. |
| `F8` | **Step Over** — thực thi 1 dòng ASM; nếu là `call` thì chạy hết hàm con rồi dừng ở dòng ngay sau `call`. |
| `F7` | **Step Into** — đi vào bên trong hàm con được gọi bởi `call` (dùng khi kiểm tra `func4`, `fun7`). |
| `F4` | **Run to selection** — chạy vọt qua vòng lặp tới đúng dòng đang chọn. |
| `Ctrl + F9` | **Execute till return** — chạy thẳng ra tới lệnh `ret` của hàm hiện tại. |
| `Ctrl + F2` | **Restart** — khởi động lại tiến trình từ đầu để thử input mới (giữ nguyên breakpoint). |
| `dump <địa_chỉ>` | Hiển thị vùng nhớ tĩnh tại `<địa_chỉ>` ở khung Dump (ví dụ `dump 0x43BFE1`). |
| `dump [<địa_chỉ_con_trỏ>]` | Đọc giá trị con trỏ đang lưu tại địa chỉ đó rồi nhảy khung Dump tới vùng nhớ đích (ví dụ `dump [0x462F8C]` để xem node đầu danh sách trên Heap). |

**Cách đọc nhanh 4 khung CPU khi đang `Paused`:**
- **Registers:** Giá trị trả về sau mỗi lệnh `call` nằm ở `EAX`.
- **Stack:** Ngay tại đầu hàm (chưa chạy `push ebp`), tham số thứ 1 nằm ở `[ESP+4]`; sau khi chạy `push ebp; mov ebp, esp`, tham số thứ 1 nằm ở `[EBP+8]`. Nhấp chuột phải → `Follow DWORD in Dump` để xem chuỗi.
- **Dump:** Đọc chuỗi ở cột ASCII bên phải; đọc mảng số hoặc Jump Table bằng chuột phải → `Integer -> Signed decimal` hoặc `Address (32-bit)`.

### 4.2. Bảng đối chiếu lệnh GDB (cho ELF trên Linux)

Khi phân tích các tệp ELF32 trên Linux, các thao tác trong `gdb` tương ứng như sau:

| Thao tác cần làm | Lệnh trong `gdb` | Tương đương trên `x32dbg` |
|---|---|---|
| Chuyển hiển thị sang cú pháp Intel | `set disassembly-flavor intel` | (mặc định là Intel) |
| Đặt Breakpoint tại hàm hoặc địa chỉ | `b buf_overflow` hoặc `b *0x080484fc` | `bp buf_overflow` / `bp 0x080484fc` |
| Chạy chương trình (có truyền input từ file) | `r < input.txt` hoặc `r arg1 arg2` | `F9` |
| Chạy qua 1 lệnh ASM (Step Over) | `ni` (`nexti`) | `F8` |
| Đi vào trong hàm `call` (Step Into) | `si` (`stepi`) | `F7` |
| Chạy tiếp tới breakpoint kế tiếp | `c` (`continue`) | `F9` |
| Chạy hết hàm hiện tại tới `ret` | `fin` (`finish`) | `Ctrl + F9` |
| Xem thanh ghi hiện tại | `i r` (`info registers`) | Khung Registers |
| Xem mã Assembly quanh `EIP` | `disas` hoặc `x/15i $eip` | Khung Disassembly |
| Xem 16 word (4-byte) trên Stack | `x/16wx $esp` (hoặc `x/16wx $ebp-0x28`) | Khung Stack |
| Đọc chuỗi ASCII tại một địa chỉ | `x/s 0x80485d0` | `dump 0x80485d0` |
| Thoát GDB | `q` | Đóng debugger |
