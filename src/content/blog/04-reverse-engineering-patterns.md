---
title: "Part 4: Reverse Engineering Patterns & Python Solvers"
titleVi: "Phần 4: Kỹ thuật Dịch ngược Mã máy và Tự động hóa Python"
description: "Five-step RE methodology, recognizing sscanf/%n checks, Jump Tables, loops, recursion (BST/exponentiation), Heap structs, Windows internals, and automated Python solvers."
descriptionVi: "Tổng hợp quy trình đọc hiểu chương trình đã biên dịch, bảng nhận diện cấu trúc C/C++ phổ biến trong Assembly cùng kỹ thuật viết script Python giải tự động."
pubDate: 2026-12-16T02:00:00
lang: vi
category: REVERSE_ENG // PATTERNS
tags:
  - reverse-engineering
  - jump-table
  - python-solver
  - windows-internals
draft: false
---

Tài liệu này tổng hợp quy trình đọc hiểu một chương trình đã biên dịch (không có mã nguồn C), bảng nhận diện các cấu trúc lập trình phổ biến trong Assembly, cùng kỹ thuật viết script Python hỗ trợ trích xuất dữ liệu và tìm đầu vào tự động.

---

## 1. Quy trình 5 bước tiếp cận một tệp nhị phân lạ

```mermaid
flowchart LR
    S1["1. Khảo sát CLI<br/>file, strings, objdump/readelf"] --> S2["2. Định vị điểm neo<br/>Strings (Shift+F12) + Xref (X)"]
    S2 --> S3["3. Đọc khung tổng quan<br/>Decompiler (F5) + Graph View"]
    S3 --> S4["4. Đối chiếu ASM<br/>Tab / x32dbg / GDB với đoạn phức tạp"]
    S4 --> S5["5. Kiểm chứng & Tự động hóa<br/>Debugger + Python solver"]
```

1. **Khảo sát nhanh ở Shell:** Xác định kiến trúc (32/64-bit), trạng thái ASLR/PIE, đọc bảng ký hiệu (`nm`, `objdump -t`) nếu chưa bị strip.
2. **Định vị vùng mã quan trọng:** Không đọc từ `WinMain` hay `_start` một cách mù quáng. Tìm chuỗi thông báo thành công/thất bại (`"Congrats!"`, `"exploded"`, `"Enter your..."`) rồi dùng `Xref` (`X`) nhảy thẳng vào hàm xử lý.
3. **Đọc cấu trúc tổng thể (`F5` + `Space`):** Dùng Decompiler để nhận biết ngay hàm đọc chuỗi gì (`sscanf`, `gets`, `strlen`), có bao nhiêu điều kiện kiểm tra và chia nhánh ra sao.
4. **Đọc chi tiết ASM khi cần độ chính xác:** Khi Hex-Rays suy luận sai thanh ghi (`__usercall`) hoặc có tính toán bit/jump table, chuyển sang Assembly (`Tab`) hoặc đặt breakpoint chạy từng bước trong `x32dbg`/`GDB`.
5. **Kiểm chứng và giải tự động:** Ghi lại ràng buộc toán học và dùng Python sinh input hoặc kiểm thử tự động.

---

## 2. Nhận diện cấu trúc C/C++ trong mã Assembly

### 2.1. Kiểm tra định dạng đầu vào bằng `sscanf`

Một kỹ thuật kiểm tra nghiêm ngặt chuỗi nhập vào là dùng định dạng `%n` ở cuối chuỗi `sscanf`:

```asm
0041210a: mov    DWORD PTR [esp+0x4], 0x43bff0     ; "%d-%c-%d%n"
00412115: call   0x411c30 <sscanf>                 ; trả về số trường đọc được vào EAX
0041211a: cmp    eax, 0x2                          ; đọc đủ 3 trường (EAX >= 3)?
0041211d: jle    explode
00412126: cmp    BYTE PTR [ebx+eax*1], 0x0         ; input[nread] == '\0' (không dư ký tự rác)?
0041212a: jne    explode
```

Ý nghĩa của `%n`: ghi số ký tự đã đọc vào biến `nread`, sau đó kiểm tra `input[nread] == '\0'` để bảo đảm toàn bộ chuỗi khớp chính xác khuôn mẫu, không cho phép nối ký tự thừa phía sau.

### 2.2. Câu lệnh `switch-case` biên dịch thành Jump Table

Khi `switch` có nhiều nhánh liên tiếp (ví dụ `case 0..7` tại `0x0041212c`), trình biên dịch không tạo 8 lệnh `cmp` liên tiếp mà tạo một **Jump Table** (mảng các con trỏ địa chỉ lệnh nằm trong `.rdata`):

```asm
cmp    DWORD PTR [ebp-0xc], 0x7          ; kiểm tra không dấu: a > 7 (hoặc a < 0)?
ja     default_explode                   ; ngoài [0..7] -> nhánh default
mov    eax, DWORD PTR [ebp-0xc]
jmp    DWORD PTR [eax*4 + 0x43bffc]      ; nhảy gián tiếp tới địa chỉ thứ a trong bảng
```

**Cách đọc bảng nhảy:** Mở địa chỉ gốc bảng nhảy (`0x0043bffc`) trong IDA (`D` chọn `dd` 4-byte) hoặc `x32dbg` (`dump 0x43BFFC` rồi chuyển sang `Address (32-bit)`), mỗi phần tử thứ `i` tương ứng trực tiếp địa chỉ khối lệnh `case i`.

### 2.3. Vòng lặp (`for`, `while`, `do-while`)

Trong Graph View của IDA, vòng lặp dễ nhận ra qua một mũi tên quay ngược từ dưới lên trên:
- **Mẫu `while` / `for` tối ưu hóa (Jump-to-middle):** Vào hàm là nhảy `jmp cond` tới khối kiểm tra ở cuối vòng lặp; nếu thỏa điều kiện thì `jle` / `jl` nhảy ngược lên đầu thân vòng lặp (ví dụ `jmp loc_80488C6` → `cmp eax, [ebp+var_14]; jle loc_80488B1`).
- **Mẫu truy hồi trên mảng:** Sử dụng thanh ghi chỉ số nhân `4` (`[ebp + eax*4 - 0x20]`) để đối chiếu phần tử sau với biểu thức tính từ phần tử trước.

### 2.4. Phép toán Bitmask và Chia lấy dư

| Mẫu Assembly | Ý nghĩa C tương ứng | Ví dụ thực hành |
|---|---|---|
| `and eax, 0x0f` | Giữ lại 4 bit thấp (`x & 15`, lấy giá trị trong khoảng `0..15`) | Lấy chỉ số tra bảng `int[16]`; tính `0x6E & 0x0F = 14` |
| `cdq ; idiv [divisor]` | Chia có dấu `EDX:EAX / divisor`, phần dư `i % divisor` nằm trong `EDX` | Kiểm tra `i % 6 == 0` |
| `lea edx, [eax-low]` + `cmp edx, high-low` + `ja` | Kiểm tra miền giá trị `low <= x <= high` chỉ với 1 lần so sánh không dấu | Kiểm tra `2 <= x <= 9` (`cmp edx, 7; ja explode`) |

### 2.5. Hàm đệ quy và Truy vết công thức

Khi thấy một hàm có lệnh `call` tới chính địa chỉ bắt đầu của nó:
1. Xác định **điều kiện dừng (Base Case)** ở phần đầu hàm (thường là `test edx, edx; je ...`).
2. Xác định **công thức gộp kết quả** ngay phía sau lệnh `call` đệ quy.

Hai mẫu đệ quy kinh điển thường gặp:
- **Tính lũy thừa `pow_rec(x, y)` (`0x004121f9`):** Khi `y == 0` trả về `1`; ngược lại trả về `x * pow_rec(x, y - 1)`, tức `x^y`.
- **Duyệt cây nhị phân tìm kiếm `bst_find(node, x)` (`0x00411f70`):**
  - `node == NULL` → trả về `-1`.
  - `node->value == x` → trả về `0`.
  - `node->value > x` (rẽ Trái `[edx+4]`) → `add eax, eax` = `2 * bst_find(left, x)` (luôn là số **chẵn**).
  - `node->value < x` (rẽ Phải `[edx+8]`) → `lea eax, [eax+eax*1+1]` = `2 * bst_find(right, x) + 1` (luôn là số **lẻ**).
  - Nhờ tính chẵn/lẻ này, từ kết quả đích (ví dụ `3`) ta suy ngược trực tiếp đường đi trên cây mà không cần thử tất cả nhánh: `3 = 2*(1) + 1` (Phải) → `1 = 2*(0) + 1` (Phải) → `0` (tại nút đích trả về `0`, hoặc có thể đi qua nhánh Trái trước đó vì `2 × 0 = 0`).

### 2.6. Cấu trúc dữ liệu động trên Heap (`struct`, Linked List, BST)

Trong Assembly không có tên trường của `struct`, mà biểu diễn qua độ lệch (offset) tính từ con trỏ gốc:

| Kiểu dữ liệu | Bố cục bộ nhớ trên Heap (`malloc(0xc)` = 12 byte) | Cách nhận diện trong ASM |
|---|---|---|
| Danh sách liên kết (`Node`) | `[ptr + 0]`: `int value`<br/>`[ptr + 4]`: `int id`<br/>`[ptr + 8]`: `struct Node *next` | Duyệt danh sách bằng `mov edx, DWORD PTR [edx+0x8]` trong vòng lặp cho tới khi gặp `0` (`NULL`). |
| Cây BST (`TreeNode`) | `[ptr + 0]`: `int value`<br/>`[ptr + 4]`: `struct TreeNode *left`<br/>`[ptr + 8]`: `struct TreeNode *right` | Rẽ nhánh trái/phải qua `[edx+0x4]` và `[edx+0x8]` sau khi so sánh `DWORD PTR [edx]` với khóa tìm kiếm. |

---

## 3. Đặc thù Dịch ngược trên Windows (`PE32 GUI`)

| Cơ chế Windows | Cách chương trình sử dụng | Cách kiểm tra nhanh |
|---|---|---|
| Điểm vào GUI `_WinMain@16` | Không bắt đầu ở `main(argc, argv)`, tạo cửa sổ/hộp thoại và vòng lặp thông điệp | Tìm hàm `_WinMain@16` hoặc lần từ chuỗi trên giao diện |
| Tài nguyên nhúng `.rsrc` | Gọi `FindResourceW`, `LoadResource`, `LockResource` nạp kiểu `RT_RCDATA` theo Resource ID để giải nén file (ví dụ một DLL tại ID `150`) | Xem tham số đẩy vào `FindResourceW` hoặc xem mục `.rsrc` bằng tool/IDA |
| Windows Registry | Lưu trạng thái cấu hình/bản quyền qua `RegOpenKeyExW` / `RegSetValueExW` / `RegQueryValueExW` tại `HKCU\Software\...` | Theo dõi tham số truyền vào API Registry hoặc xóa key để thử lại |
| Global Hook (`WH_KEYBOARD`) | `SetWindowsHookEx(WH_KEYBOARD, ...)` bắt phím trên mọi ứng dụng nên Windows bắt buộc tiêm mã callback từ file `.dll` riêng vào không gian địa chỉ tiến trình khác | Giải thích lý do nhiều app GUI phải nhúng và giải nén `.dll` vào `%TEMP%` |

---

## 4. Tự động hóa phân tích và viết Solver bằng Python

Các kỹ thuật tự động hóa phổ biến bằng Python khi xử lý bài toán dịch ngược:

1. **Đọc trực tiếp chuỗi/bảng dữ liệu từ tệp nhị phân:**
   - Mở tệp bằng `open(path, "rb")`, tìm theo marker hoặc quy đổi `RawOffset = VA - Section_VA + Section_RawOffset`.
   - Dùng `struct.unpack_from("<8I", data, off)` để đọc nhanh mảng số nguyên 32-bit Little-Endian hoặc bảng Jump Table.
2. **Trích xuất chuỗi và thử tự động (String Extraction & Testing):**
   - Dùng `re.findall(rb"[\x20-\x7e]{6,}", data)` gom toàn bộ chuỗi ASCII ứng viên rồi đẩy qua `subprocess.Popen(..., stdin=PIPE, stdout=PIPE)` và `p.communicate(...)` để kiểm tra phản hồi.
3. **Keygen / Giải hệ ràng buộc toán học:**
   - Dịch lại đúng logic biến đổi trong ASM (như sắp xếp Bubble Sort + công thức trung bình cộng `(sorted_user[i] + arr[i]) // 2`) sang Python để sinh mật khẩu chính xác cho bất kỳ `username` đầu vào nào.
