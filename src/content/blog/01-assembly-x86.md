---
title: "Part 1: x86 32-bit Assembly (AT&T & Intel Syntax)"
titleVi: "Phần 1: Hợp ngữ x86 32-bit (Chuẩn AT&T và Intel)"
description: "Comprehensive reference on x86 32-bit registers, EFLAGS, addressing modes (LEA vs MOV), core instructions, Linux int 0x80 syscalls, and stack-preserved loop execution."
descriptionVi: "Tổng hợp kiến trúc tập lệnh x86 32-bit dùng trong lập trình hợp ngữ Linux (GAS) và đọc mã dịch ngược (IDA, Ghidra, x32dbg, objdump)."
pubDate: 2026-12-16T05:00:00
lang: vi
category: REVERSE_ENG // X86_ASM
tags:
  - x86
  - assembly
  - reverse-engineering
  - linux-syscall
draft: false
---

Tài liệu này tổng hợp kiến trúc tập lệnh **x86 32-bit** dùng trong lập trình hợp ngữ Linux (`GNU Assembler`) và phân tích mã dịch ngược trên `objdump`, `IDA Pro`, `Ghidra` hoặc `x32dbg`.

---

## 1. Hai chuẩn cú pháp: AT&T (`GAS`) và Intel (`objdump`, `IDA`, `x32dbg`)

Khi viết mã nguồn hợp ngữ cho trình biên dịch GNU Assembler (`as`), mã nguồn dùng cú pháp **AT&T**. Khi phân tích tệp nhị phân bằng `objdump -d -M intel`, `IDA Pro`, `Ghidra` hoặc `x32dbg`, mã lệnh hiển thị theo cú pháp **Intel**.

| Tiêu chí | Cú pháp AT&T (`GAS`) | Cú pháp Intel (`IDA`, `x32dbg`, `objdump -M intel`) |
|---|---|---|
| Thứ tự toán hạng | `opcode nguồn, đích` (`src, dst`) | `opcode đích, nguồn` (`dst, src`) |
| Tiền tố thanh ghi | Có dấu `%` (`%eax`, `%ebx`) | Không có tiền tố (`eax`, `ebx`) |
| Tiền tố hằng số (Immediate) | Có dấu `$` (`$10`, `$'0'`) | Không có tiền tố (`10`, `0Ah`, `'0'`) |
| Hậu tố kích thước toán hạng | Gắn vào lệnh: `b` (1 byte), `w` (2 byte), `l` (4 byte). Ví dụ: `movl`, `addb` | Dùng từ khóa kích thước ở toán hạng bộ nhớ: `BYTE PTR`, `WORD PTR`, `DWORD PTR` |
| Truy cập ô nhớ (Dereference) | Dùng ngoặc tròn: `(%ebx)`, `-12(%ebp)` | Dùng ngoặc vuông: `[ebx]`, `[ebp-0xc]` |
| Biểu thức `base + index*scale + disp` | `disp(base, index, scale)` | `[base + index*scale + disp]` |
| Ví dụ lệnh di chuyển hằng số | `movl $0x0a, -12(%ebp)` | `mov DWORD PTR [ebp-0xc], 0xa` |
| Ví dụ phép trừ | `subl %eax, %ecx` (`ecx = ecx - eax`) | `sub ecx, eax` (`ecx = ecx - eax`) |

> **Lưu ý quan trọng với lệnh `cmp`:**
> - Trong Intel: `cmp a, b` tính `a - b` để cập nhật cờ, rồi các lệnh `jg`/`jl` hiểu theo nghĩa `a > b` / `a < b`.
> - Trong AT&T: `cmpl %ecx, en` tính `en - %ecx` (toán hạng sau trừ toán hạng trước). Ví dụ trong bài đếm ký số `c2.4.s`, cặp lệnh `cmpl %ecx, en` kèm `jl .Done` có nghĩa là nhảy tới `.Done` khi `en < %ecx` (tức `%ecx > en`).

---

## 2. Kiến trúc thanh ghi x86 32-bit và `EFLAGS`

### 2.1. Thanh ghi đa dụng (General-Purpose Registers)

Mỗi thanh ghi 32-bit có thể truy cập ở các kích thước nhỏ hơn (16-bit và 8-bit):

```text
 31                16 15        8 7         0
+--------------------+-----------+-----------+
|        EAX         |    AH     |    AL     |   <- 32-bit: EAX | 16-bit: AX | 8-bit: AH, AL
+--------------------+-----------+-----------+
|        EBX         |    BH     |    BL     |   <- 32-bit: EBX | 16-bit: BX | 8-bit: BH, BL
+--------------------+-----------+-----------+
|        ECX         |    CH     |    CL     |   <- 32-bit: ECX | 16-bit: CX | 8-bit: CH, CL
+--------------------+-----------+-----------+
|        EDX         |    DH     |    DL     |   <- 32-bit: EDX | 16-bit: DX | 8-bit: DH, DL
+--------------------+-----------+-----------+
|        ESI         |          SI           |   <- Source Index (địa chỉ nguồn)
+--------------------+-----------------------+
|        EDI         |          DI           |   <- Destination Index (địa chỉ đích)
+--------------------+-----------------------+
|        EBP         |          BP           |   <- Base Pointer (gốc Stack Frame hiện tại)
+--------------------+-----------------------+
|        ESP         |          SP           |   <- Stack Pointer (đỉnh Stack hiện tại)
+--------------------+-----------------------+
```

| Thanh ghi | Vai trò quy ước trong x86 32-bit | Phân loại bảo toàn (theo ABI chuẩn) |
|---|---|---|
| `EAX` | Lưu giá trị trả về của hàm; số hiệu system call (`int $0x80`); nửa thấp của tích/số bị chia | Caller-saved (hàm con có thể ghi đè) |
| `ECX` | Biến đếm vòng lặp; đối số trong `__fastcall` | Caller-saved |
| `EDX` | Nửa cao của số bị chia 64-bit (`EDX:EAX`) trong `div`/`idiv`; đối số trong `__usercall` | Caller-saved |
| `EBX` | Thanh ghi nền lưu con trỏ/biến lâu dài; đối số 1 của syscall Linux (`int $0x80`) | Callee-saved (hàm con phải `push`/`pop` nếu dùng) |
| `ESI`, `EDI` | Chỉ số mảng, chuỗi (`rep movs` / `qmemcpy`) | Callee-saved |
| `EBP` | Giữ cố định mốc đáy của Stack Frame | Callee-saved |
| `ESP` | Trỏ tới đỉnh Stack (thấp nhất); tự thay đổi bởi `push`, `pop`, `call`, `ret`, `leave` | Quản lý bởi prologue/epilogue |
| `EIP` | Instruction Pointer: chứa địa chỉ lệnh kế tiếp CPU sẽ thực thi (không gán trực tiếp bằng `mov`) | Thay đổi bởi `jmp`, `jcc`, `call`, `ret` |

### 2.2. Thanh ghi cờ `EFLAGS`

Các lệnh tính toán (`add`, `sub`, `cmp`, `test`) cập nhật các bit cờ trong `EFLAGS` để lệnh nhảy có điều kiện quyết định hướng đi:

| Cờ | Tên đầy đủ | Ý nghĩa |
|---|---|---|
| `ZF` | Zero Flag | Bằng `1` khi kết quả phép tính bằng `0` (hoặc hai toán hạng của `cmp` bằng nhau). |
| `SF` | Sign Flag | Bằng `1` khi bit dấu (MSB) của kết quả bằng `1` (số âm theo bù 2). |
| `CF` | Carry Flag | Bằng `1` khi có nhớ/mượn ngoài phạm vi 32-bit (dùng cho so sánh **không dấu**). |
| `OF` | Overflow Flag | Bằng `1` khi xảy ra tràn số **có dấu** (hai số dương cộng thành âm hoặc ngược lại). |

---

## 3. Chế độ địa chỉ hóa và phân biệt `LEA` với `MOV`

### 3.1. Công thức địa chỉ tổng quát (SIB + Displacement)

x86 hỗ trợ tính địa chỉ theo biểu thức:

```text
Effective Address = Base + Index × Scale + Displacement
```

Trong đó `Scale ∈ {1, 2, 4, 8}` (thường tương ứng kích thước phần tử mảng: `char = 1`, `short = 2`, `int` / con trỏ `= 4`).

Ví dụ thực tế thường gặp khi dịch ngược:
- Truy cập phần tử mảng `int` trên Stack: `mov eax, DWORD PTR [ebp + eax*4 - 0x48]`.
- Nhảy qua bảng Jump Table: `jmp DWORD PTR [eax*4 + 0x43bffc]`.
- Truy cập ký tự thứ 2 của bộ đệm tĩnh (`c2.2.s`): `movzbl input+1, %ebx`.

### 3.2. Phân biệt `MOV` và `LEA`

| Lệnh | Tác dụng thực tế | Ví dụ thực hành |
|---|---|---|
| `mov eax, DWORD PTR [ebp-0x27]` | Đọc **nội dung** (4 byte) đang lưu tại địa chỉ `ebp - 0x27` đưa vào `eax`. | Đọc giá trị biến cục bộ `int x`. |
| `lea eax, [ebp-0x27]` | Tính **địa chỉ** `ebp - 0x27` rồi nạp con số địa chỉ đó vào `eax` (không đọc RAM). | Lấy con trỏ `&buf` truyền cho `gets()` hoặc `sscanf()`. |
| `lea ecx, [edx+eax*1]` | Tận dụng bộ tính địa chỉ của `lea` để thực hiện phép cộng số học mà không ảnh hưởng cờ `EFLAGS`. | Tính `arg1 + arg2` hoặc `x - 2` bằng `lea edx, [eax-2]`. |

---

## 4. Tập lệnh x86 cốt lõi

### 4.1. Di chuyển dữ liệu và mở rộng kích thước

- `mov dst, src`: sao chép dữ liệu cùng kích thước. Lưu ý đặc biệt: ghi vào thanh ghi 32-bit (ví dụ `mov eax, 1`) sẽ tự xóa 0 phần cao; ghi vào `al` hoặc `ax` giữ nguyên các bit cao của `eax`.
- `movzbl src, dst` (AT&T) / `movzx dst, src` (Intel): mở rộng **không dấu** (Zero-Extend) từ 8-bit/16-bit lên 32-bit bằng cách điền các bit `0` ở đầu. Ví dụ: `movzbl input, %eax` nạp 1 byte ASCII vào `%al` và xóa sạch 24 bit cao của `%eax`.
- `movsbl src, dst` / `movsx dst, src`: mở rộng **có dấu** (Sign-Extend), sao chép bit dấu vào các bit cao (ví dụ `movsx eax, al`).
- `cdq`: mở rộng dấu của 32-bit `EAX` thành cặp 64-bit `EDX:EAX` (nếu `EAX >= 0` thì `EDX = 0`, nếu `EAX < 0` thì `EDX = 0xFFFFFFFF`), bắt buộc trước `idiv`.

### 4.2. Số học và phép chia 64-bit `EDX:EAX`

- `add`, `sub`, `inc`, `dec`: cộng, trừ, tăng/giảm 1 đơn vị.
- `imul`: nhân có dấu. Dạng 2 toán hạng `imul eax, ecx` hoặc `imull $10, %eax` lưu kết quả 32-bit vào toán hạng đích.
- `div src` (không dấu) và `idiv src` (có dấu): luôn chia cặp 64-bit **`EDX:EAX`** cho `src`:
  - Thương số (Quotient) → **`EAX`**
  - Số dư (Remainder) → **`EDX`**

> **Bẫy phổ biến với `div` / `idiv`:** Nếu quên xóa/mở rộng `EDX` trước khi chia, giá trị rác trong `EDX` làm số bị chia 64-bit bị sai hoặc gây lỗi tràn thương (`SIGFPE` / Divide Error).
> - Chia **không dấu** (`divl`): luôn chạy `xorl %edx, %edx` trước.
> - Chia **có dấu** (`idiv`): luôn chạy `cdq` trước (ví dụ `cdq; idiv DWORD PTR [ebp+var_28]`).

### 4.3. Logic, dịch bit và kiểm tra

- `and`, `or`, `xor`, `not`: phép toán trên từng bit.
  - `xor eax, eax` thường dùng để gán `eax = 0` vì mã máy ngắn hơn `mov eax, 0`.
  - `and eax, 0x0f` dùng làm mặt nạ giữ lại 4 bit thấp (`0..15`).
- `shl` / `shr`: dịch trái / dịch phải logic (chèn bit `0`).
- `sar`: dịch phải số học (giữ nguyên bit dấu, tương đương chia `2^k` cho số có dấu).
- `test a, b`: thực hiện phép `a & b`, chỉ cập nhật cờ (`ZF`, `SF`), **không sửa toán hạng**. Hay gặp nhất là `test eax, eax` (kiểm tra `eax == 0` hay `!= 0`, hoặc âm/dương).

### 4.4. So sánh và lệnh nhảy có điều kiện

Lệnh `cmp a, b` (Intel) thực hiện `a - b` không lưu kết quả, chỉ đặt cờ `EFLAGS`:

| Lệnh nhảy | Điều kiện cờ | Ý nghĩa (Intel `cmp a, b`) | Nhóm kiểu dữ liệu |
|---|---|---|---|
| `jmp` | (không điều kiện) | Luôn nhảy | Chung |
| `je` / `jz` | `ZF == 1` | `a == b` (hoặc kết quả `== 0`) | Chung |
| `jne` / `jnz` | `ZF == 0` | `a != b` (hoặc kết quả `!= 0`) | Chung |
| `jg` / `jge` | `ZF == 0 && SF == OF` / `SF == OF` | `a > b` / `a >= b` | **Số có dấu (Signed)** |
| `jl` / `jle` | `SF != OF` / `ZF == 1 \|\| SF != OF` | `a < b` / `a <= b` | **Số có dấu (Signed)** |
| `ja` / `jae` | `CF == 0 && ZF == 0` / `CF == 0` | `a > b` / `a >= b` | **Số không dấu (Unsigned)** |
| `jb` / `jbe` | `CF == 1` / `CF == 1 \|\| ZF == 1` | `a < b` / `a <= b` | **Số không dấu (Unsigned)** |

> **Mẹo kiểm tra miền `[low, high]` bằng 1 lần nhảy không dấu:** Để kiểm tra `2 <= x <= 9`, trình biên dịch tính `edx = x - 2` rồi so sánh không dấu `cmp edx, 7; ja explode`. Nếu `x < 2` (ví dụ `x = 1`), `x - 2 = 0xFFFFFFFF` lớn hơn `7` khi xét không dấu, nên bắt được cả 2 đầu mút chỉ bằng một lệnh `ja`.

---

## 5. Cấu trúc chương trình Assembly Linux 32-bit và System Call

### 5.1. Các section và chỉ thị hợp ngữ (`GAS`)

| Section / Chỉ thị | Mục đích | Ví dụ |
|---|---|---|
| `.section .data` | Khai báo biến/chuỗi hằng đã khởi tạo giá trị | `output: .string "Love UIT"` (tự thêm `\0`), `newline: .byte 10`, `cnt: .long 0` |
| `.section .bss` | Cấp phát vùng nhớ chưa khởi tạo (không chiếm dung lượng đĩa) | `.lcomm input, 5` (cấp 5 byte cho `input`) |
| `.section .text` | Chứa mã lệnh thực thi; `.globl _start` công bố điểm vào cho linker | `_start:` |
| `. - label - 1` | Tính độ dài chuỗi ngay lúc biên dịch (`.` là địa chỉ hiện tại) | `len = . - output - 1` |

### 5.2. Lời gọi hệ thống Linux 32-bit (`int $0x80`)

Trong kiến trúc x86 Linux 32-bit, chương trình user-space giao tiếp với nhân qua ngắt phần mềm `int $0x80`. Mã số syscall đặt ở `%eax`, các tham số đặt lần lượt vào `%ebx`, `%ecx`, `%edx`:

| Tên Syscall | `%eax` | `%ebx` | `%ecx` | `%edx` | Tác dụng |
|---|---|---|---|---|---|
| `SYS_EXIT` | `1` | mã thoát (`0` nếu mặc định) | — | — | Kết thúc tiến trình an toàn |
| `SYS_READ` | `3` | `0` (`STDIN`) | địa chỉ buffer (`$input`) | số byte tối đa đọc | Đọc dữ liệu từ bàn phím/stdin |
| `SYS_WRITE` | `4` | `1` (`STDOUT`) / `2` (`STDERR`) | địa chỉ chuỗi (`$msg`) | độ dài byte (`$len`) | In chuỗi/ký tự ra màn hình |

Quy trình biên dịch và liên kết thủ công thành tệp ELF32:

```bash
as --32 -o c2.1.o c2.1.s
ld -m elf_i386 -o c2.1 c2.1.o
```

---

## 6. Xử lý chuỗi/số và mô phỏng vòng lặp bảo toàn thanh ghi

### 6.1. Quy đổi ASCII và số nguyên

Do bảng mã ASCII đặt `'0'` tại `48` (`0x30`) đến `'9'` tại `57` (`0x39`):
- **Ký tự sang số:** `subb $'0', %al` (chuyển `'5'` thành `5`).
- **Số có nhiều chữ số (`c2.5.s`):** nhân từng hàng với trọng số lũy thừa 10:

```text
year = d0 × 1000 + d1 × 100 + d2 × 10 + d3
```

- **Số sang chuỗi 2 chữ số (`c2.5.s`):** chia số đó cho `10` bằng `divl %ebx` (`%ebx = 10`), thương `%al` là hàng chục, dư `%dl` là hàng đơn vị, sau đó cộng `'0'` vào cả hai rồi ghi ra bộ nhớ `res` và `res+1`.

### 6.2. Mô phỏng vòng lặp bảo toàn thanh ghi qua Stack (`c2.4.s`)

Trong bài toán đếm số chia hết cho 10 (`c2.4.s`), thanh ghi `%ecx` được dùng làm biến chạy `i` từ `st` đến `en`. Tuy nhiên bên trong thân vòng lặp cần dùng `%ecx = 10` làm số chia cho lệnh `divl %ecx`. Để không làm mất giá trị biến chạy `i`, chương trình đẩy `%ecx` lên Stack trước khi tính toán và lấy lại sau đó:

```mermaid
flowchart TD
    Init["movl st, %ecx (i = st)"] --> Cond{"cmpl %ecx, en<br/>i > en ?"}
    Cond -- "jl .Done (i > en)" --> Done["Chuyển sang .Done in kết quả"]
    Cond -- "tiếp tục (i <= en)" --> Push["pushl %ecx<br/>Lưu i lên Stack"]
    Push --> Div["movl %ecx, %eax ; xorl %edx, %edx<br/>movl $10, %ecx ; divl %ecx<br/>(%edx = i % 10)"]
    Div --> Pop["popl %ecx<br/>Khôi phục i từ Stack"]
    Pop --> Inc["incl %ecx (i = i + 1)"]
    Inc --> Check{"%edx == 0 ?"}
    Check -- "Không (jne .L)" --> Cond
    Check -- "Có" --> Cnt["incl cnt (cnt++)"] --> Cond
```

Minh họa trạng thái thanh ghi và Stack tại một vòng lặp giả sử `st = 20`, `ESP = 0xffffd000`:

| Bước thực thi | Lệnh Assembly | `%ecx` | `%eax` | `%edx` | Đỉnh Stack `[ESP]` |
|---|---|---|---|---|---|
| 1. Kiểm tra điều kiện | `cmpl %ecx, en` | `20` | — | — | (trống) |
| 2. Lưu biến chạy | `pushl %ecx` | `20` | — | — | `0xffffcffc`: `20` (`ESP` giảm 4) |
| 3. Chuẩn bị & chia 10 | `movl %ecx, %eax; xorl %edx,%edx; movl $10, %ecx; divl %ecx` | `10` | `2` (thương) | `0` (dư) | `0xffffcffc`: `20` |
| 4. Khôi phục biến chạy | `popl %ecx` | `20` | `2` | `0` | (đã thu hồi, `ESP = 0xffffd000`) |
| 5. Tăng biến chạy & đếm | `incl %ecx; cmpl $0, %edx; incl cnt` | `21` | `2` | `0` | (trống) |
