Kế hoạch hiện tại đã giải quyết được những bẫy lớn nhất (như tránh dùng `filter: invert(1)` trên `html/body`, gom WebGL Loupe về 1 context duy nhất, và tách `identity.ts` để deploy tĩnh lên InfinityFree). Tuy nhiên, khi đi vào triển khai thực tế với **Astro 5 + WebGL + Tiếng Việt + InfinityFree**, bản plan này vẫn còn **6 lỗ hổng kỹ thuật** có thể gây lỗi hiển thị, sai lệch dữ liệu giám định số (Forensic) hoặc lỗi 500 khi deploy.

---

## 1. 6 Lỗ hổng kỹ thuật cần vá trước khi code

### 1.1. `Instrument Serif` không hỗ trợ đầy đủ dấu tiếng Việt

* **Vấn đề:** Bộ font `Instrument Serif` trên Google Fonts chỉ hỗ trợ `latin` và `latin-ext`, thiếu các ký tự dấu kép tiếng Việt (`Ắ`, `Ặ`, `Ệ`, `Ỗ`, `Ự`). Khi bật chế độ `VI`, trình duyệt sẽ tự fallback các chữ có dấu sang `Georgia` ngay giữa từ, làm gãy thẩm mỹ tiêu đề lớn.
* **Cách sửa:** Chuyển `--font-display` sang **`Cormorant Garamond`** (hoặc dùng `Instrument Serif` cho `en` và tự động đổi sang `Cormorant Garamond` / `Fraunces` qua selector `[data-locale="vi"]` trong `tokens.css`). Cả hai đều giữ trọn nét thanh–đậm sang trọng như poster *Into The Void* nhưng hỗ trợ 100% Unicode tiếng Việt.

### 1.2. Nén `AVIF`/`WebP` sẽ phá hủy dữ liệu LSB Steganography

* **Vấn đề:** Trong plan, bạn dùng `<Picture 'webp']} formats="{['avif',"/>` để hiển thị ảnh, sau đó dùng `DarkroomLightbox` để đọc bit thấp nhất (`channel & 1`) và giải mã `hiddenPayload`. Tuy nhiên, **AVIF và WebP là định dạng nén mất dữ liệu (lossy)** — quá trình nén của Sharp sẽ làm biến đổi toàn bộ bit cuối của pixel, biến thông điệp ẩn thành nhiễu ngẫu nhiên.
* **Cách sửa:**
1. Tạo một script build-time nhỏ (`scripts/embedStego.mjs`) nhúng **header + payload JSON thật** (`OV1\0` + độ dài + metadata) vào các bit LSB của file gốc `.png` trong `src/assets/photos/`.
2. Khi mở `DarkroomLightbox`, nạp URL của **file `.png` gốc không nén** (`photo.image.src` từ ES import của Astro) vào `<canvas>` ẩn để tính biểu đồ **RGB Histogram** và giải mã **LSB Bit-Plane**. Như vậy tính năng giải mã Steganography hoạt động thật 100% trên từng bit ảnh chứ không phải dữ liệu giả lập.



### 1.3. `ClientRouter` của Astro 5 sẽ reset `FORENSIC` và `VI` khi chuyển trang

* **Vấn đề:** Script inline trong `<head>` chỉ chạy ở lần tải trang đầu tiên. Khi người dùng bấm vào một bài write-up `/logs/[slug]`, `ClientRouter` sẽ thay thế thẻ `<html>` bằng HTML tĩnh mặc định (`data-mode="optic" data-locale="en"`), làm giao diện bị nháy ngược về tiếng Anh / nền đen.
* **Cách sửa:** Bắt buộc đăng ký thêm sự kiện `document.addEventListener('astro:after-swap', syncAttributesFromStorage)` trong `BaseLayout.astro` để giữ nguyên trạng thái `FORENSIC` và `VI` xuyên suốt quá trình chuyển trang.

### 1.4. Giật khung hình & Lệch tọa độ ở `InversionLoupeOverlay`

* **Vấn đề:**
* Nạp trực tiếp ảnh gốc độ phân giải cao (`2000px+`) vào `gl.texImage2D` ngay lúc `mouseenter` sẽ làm khựng main-thread 50–150ms.
* Nếu ảnh trong `SpatialPhotoStream` bị cắt khung (`object-fit: cover`) hoặc đang trôi theo parallax của Lenis, tọa độ UV của kính lúp WebGL sẽ lệch khỏi bức ảnh bên dưới.


* **Cách sửa:**
* Giữ ảnh trong gallery đúng tỷ lệ gốc (`width: 100%; height: auto;`) để `getBoundingClientRect()` khớp 1:1 với tỷ lệ pixel ảnh.
* Dùng `createImageBitmap(img, { resizeWidth: 1024 })` và cache `WebGLTexture` trong `WeakMap` để chuyển đổi giữa các ảnh tức thì ở 60fps.
* Thêm fallback tự động bằng CSS (`backdrop-filter: invert(1)`) nếu trình duyệt/JSDOM không khởi tạo được WebGL context.



### 1.5. Rủi ro lỗi `500 Internal Server Error` trên InfinityFree

* **Vấn đề:** Hosting miễn phí của InfinityFree chặn một số chỉ thị trong `.htaccess` nếu không bọc kiểm tra module, đồng thời chưa cấu hình sẵn MIME type cho `.avif`.
* **Cách sửa:** Bọc toàn bộ quy tắc trong `<IfModule mod_rewrite.c>`, `<IfModule mod_headers.c>`, và khai báo rõ `AddType image/avif .avif` + `AddType image/webp .webp` trong `<IfModule mod_mime.c>`.

### 1.6. Bảo vệ Vitest / JSDOM khỏi lỗi WebGL & `matchMedia`

* **Vấn đề:** JSDOM không hỗ trợ `canvas.getContext('webgl')` và `window.matchMedia`. Nếu không bọc điều kiện kiểm tra an toàn, toàn bộ test component sẽ báo lỗi.
* **Cách sửa:** Mọi hàm khởi tạo WebGL và `viewportStore` phải kiểm tra `typeof window !== 'undefined'` và `gl !== null` trước khi gọi API đồ họa.

---

## 2. Các nâng cấp giúp tăng chiều sâu "InfoSec × Nhiếp ảnh"

* **Phím tắt toàn cục (`/` hoặc `Ctrl + K`):** Bấm ở bất kỳ đâu trên trang sẽ nhảy thẳng xuống `ContactTerminal` và focus vào ô nhập lệnh (`optic`, `forensic`, `vi`, `en`, `pgp`, `verify`), biến footer thành một chiếc console thực thụ mà không làm rối giao diện bên trên.
* **Xác thực toàn vẹn SHA-256 thực tế (`Web Crypto API`):** Thay vì chỉ in chuỗi hash tĩnh dưới ảnh, nút `[ VERIFY ]` cạnh mã SHA-256 sẽ dùng `crypto.subtle.digest('SHA-256', buffer)` tính toán trực tiếp từ file ảnh đang tải và hiển thị trạng thái `[ INTEGRITY: VERIFIED ]`.
* **Chế độ `Split-Compare` trong Lightbox:** Cho phép kéo thanh trượt ngay trên ảnh trong Darkroom Lightbox để so sánh trực tiếp một nửa là ảnh gốc (Optic) và một nửa là ảnh âm bản / mặt phẳng bit LSB (Forensic).

---

## 3. Bản Implementation Plan hoàn chỉnh (Đã tích hợp toàn bộ bản vá)

Bạn có thể sử dụng trực tiếp bản kế hoạch đã nâng cấp dưới đây để triển khai:

```markdown
# Enhanced Implementation Plan — Optical Void // Forensic Darkroom Portfolio

## Goal Description

Design and build a bespoke, avant-garde personal portfolio inside `c:\Users\Hacker.Nasa\Documents\nonsense\portfolio` for a **Cybersecurity Researcher & Photographer**, built around the **"Optical Void // Forensic Darkroom"** visual system.

### Core Pillars
- **Zero-Card Spatial Architecture**: No boxed cards, rounded containers, or SaaS grids. Typography, research indices, and photography float inside a deep void (`#040406`) anchored only by `1px` hairline rules (`rgba(255, 255, 255, 0.07)`), `+` registration crosshairs, orbital SVG geometry, and `tabular-nums` coordinate telemetry.
- **Dual Visual Modes (`[ OPTIC // FORENSIC ]`)**: Live HUD toggle switching between **OPTIC** (pitch-black chromatic prism dispersion void) and **FORENSIC** (high-contrast monochrome X-ray inversion inspection grid with telemetry overlays and inverted photo inspection), preserved across Astro View Transitions (`astro:after-swap`).
- **Bilingual HUD (`EN // VI`)**: Instant client-side localization switch across hero micro-copy, navigation, EXIF notes, security research logs, and interactive terminal strings, with Vietnamese-safe editorial serif typography.
- **Authentic WebGL (`ogl`) + Real Forensic Darkroom Tooling**:
  - Persistent `transition:persist` Hero Void prism refraction & chromatic aberration dispersion shader reacting smoothly to cursor velocity (`OGL`).
  - Pooled single-context GPU **Inversion Loupe** on photograph hover using cached `ImageBitmap` textures (`WeakMap`) and natural aspect-ratio geometry (`width: 100%; height: auto`) for 1:1 coordinate precision.
  - Full-screen **Darkroom Lightbox** with **Split-Compare slider**, real-time HTML5 Canvas **RGB / Luminance Histogram**, live **Web Crypto `SHA-256` Integrity Verification**, and real **LSB Steganography Bit-Plane Decoder** reading genuine embedded telemetry from lossless source PNG plates.
- **Inertial Motion (`lenis` + `gsap`) + Global CLI Shortcut (`/` or `Ctrl+K`)**: Velocity-driven scroll parallax, hex-to-text cryptographic scramble reveals on Security Research Logs, SVG wireframe topology previews on hover, and quick keyboard command access.
- **Static InfinityFree + ZeroSSL Readiness**: Pre-rendered static `dist/` output via Astro 5 (`ClientRouter` + `/logs/[slug]` static routes), centralized identity/PGP placeholders (`src/config/identity.ts`), safe `<IfModule>` `.htaccess` with explicit `.avif`/`.webp` MIME types, and `.well-known/pki-validation/` instructions.

---

## Architecture Overview

```mermaid
flowchart TD
  Layout["BaseLayout.astro (ClientRouter + Pre-hydration & astro:after-swap Sync)"] --> WebGL["VoidPrismCanvas (transition:persist OGL WebGL + CSS Fallback)"]
  Layout --> HUD["HudBar Island (OPTIC/FORENSIC + EN/VI + Live Cursor Coords)"]
  Layout --> PageHome["index.astro (Main Void)"]
  Layout --> PageLog["logs/[slug].astro (Static Technical Write-ups)"]

  PageHome --> Hero["VoidHero (Orbital SVG + Editorial Serif + Micro-copy)"]
  PageHome --> Stream["SpatialPhotoStream (Astro Picture AVIF/WebP + Lossless PNG Forensic Ref + Pooled Loupe)"]
  PageHome --> Research["ResearchIndex (Hex-Scramble Reveals + Wireframe Topology Preview)"]
  PageHome --> Terminal["ContactTerminal (Global '/' Shortcut + PGP Copy + Live Hash Verify + Signal Form)"]
  Stream --> Lightbox["DarkroomLightbox Island (Split X-Ray + RGB Histogram + Real LSB Bit-Plane Decoder)"]

```

---

## Proposed Changes

### 1. Project Scaffold, Asset Pipeline & Static Hosting

#### [NEW] `package.json`

Astro 5 + React 19 + TypeScript strict dependencies:

* Core: `astro`, `@astrojs/react`, `react`, `react-dom`, `sharp`
* Graphics & Motion: `ogl`, `gsap`, `lenis`
* Tooling & Tests: `typescript`, `@astrojs/check`, `@types/react`, `@types/react-dom`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`
* Scripts: `"dev"`, `"build"`, `"preview"`, `"check": "astro check && tsc --noEmit"`, `"test": "vitest run"`

#### [NEW] `astro.config.mjs` & `tsconfig.json`

* Configure `output: 'static'`, `integrations: [react()]`, `site: 'https://YOUR_INFINITYFREE_DOMAIN'`.
* Configure strict TypeScript (`astro/tsconfigs/strict`) with path alias `@/* -> src/*`.

#### [NEW] `public/.htaccess`, `public/.well-known/pki-validation/README_ZEROSSL_PLACEHOLDER.txt`, & `docs/DEPLOY_INFINITYFREE_ZEROSSL.md`

* InfinityFree-safe Apache configuration:
* Wrap all rules in `<IfModule mod_rewrite.c>`, `<IfModule mod_headers.c>`, and `<IfModule mod_mime.c>` to avoid shared-hosting 500 errors.
* Explicitly register `AddType image/avif .avif` and `AddType image/webp .webp`.
* Exclude `/.well-known/(pki-validation|acme-challenge)/` from rewrites for ZeroSSL HTTP validation, provide clean `404.html` routing, and include commented HTTPS redirect rules.



---

### 2. Design Tokens, Vietnamese-Safe Typography & Global Spatial System

#### [NEW] `src/styles/tokens.css` & `src/styles/global.css`

* **Vietnamese-Safe Editorial Typography Stack**:
* `--font-display: 'Instrument Serif', 'Cormorant Garamond', Georgia, serif;`
* `[data-locale="vi"] { --font-display: 'Cormorant Garamond', Georgia, serif; }` (guarantees full native Vietnamese diacritic coverage without mid-word glyph fallback)
* `--font-mono: 'JetBrains Mono', ui-monospace, monospace;` (`font-variant-numeric: tabular-nums` for coordinates, EXIF telemetry, and `SHA-256` digests)
* `--font-sans: 'Be Vietnam Pro', system-ui, sans-serif;`


* **Mode Tokens (`[data-mode="optic"]` vs `[data-mode="forensic"]`)**:
* **OPTIC**: `--bg-void: #040406`, `--ink-primary: #F2F2F5`, `--ink-muted: #7A7D85`, `--grid-hairline: rgba(255, 255, 255, 0.07)`, `--prism-magenta: #FF2A6D`, `--prism-cyan: #05D9E8`, `--prism-violet: #7000FF`.
* **FORENSIC**: `--bg-void: #ECECE6`, `--ink-primary: #090A0D`, `--ink-muted: #4D515C`, `--grid-hairline: rgba(9, 10, 13, 0.13)`, exposed registration grid marks, sharp cyan/magenta inspection markers, and X-ray negative plate styling.


* Hairline spatial utility classes: `.ov-crosshair`, `.ov-hairline-x`, `.ov-hairline-y`, subtle `.ov-grain-layer`, strictly **0 rounded boxes or card shadows**.

---

### 3. Centralized Data, Bilingual Localization & Authentic Stego Photo Plates

#### [NEW] `src/config/identity.ts`

* Centralized replaceable identity configuration (`handle`, `fullNamePlaceholder`, `role`, `locationCoords`, `domainPlaceholder`, `emailPlaceholder`, `formEndpointPlaceholder`, `pgpFingerprint`, `pgpPublicKeyBlock`, `copyrightNotice`).

#### [NEW] `src/i18n/types.ts`, `src/i18n/en.ts`, `src/i18n/vi.ts`

* Complete bilingual dictionary covering HUD labels, Hero title/micro-copy (`SOMEWHERE BETWEEN REALITY AND SIGNAL`), gallery inspector strings (Split X-Ray / Histogram / LSB Steganography / EXIF / Live SHA-256 Verify), research log abstracts, and terminal CLI responses.

#### [NEW] `scripts/generateForensicPlates.mjs`, `src/assets/photos/*.png`, & `src/data/photos.ts`

* Generate 5 high-contrast darkroom/cyber-optics/brutalist lossless `.png` plates in `src/assets/photos/` with **real LSB-encoded steganography headers & JSON payloads** (`OV1\0` magic bytes + UTF-8 telemetry in least-significant RGB bits) and compute each file's true `SHA-256` digest.
* In `src/data/photos.ts`, import each `.png` via Astro's static image import (`ImageMetadata`) so:
* `SpatialPhotoStream` renders compressed `<Picture formats={['avif', 'webp']} />` for fast page loads.
* `DarkroomLightbox` receives `rawPngUrl: plate.src` (the untouched lossless PNG asset) so pixel-level **LSB Bit-Plane extraction**, **RGB Histogram**, and **Web Crypto `SHA-256` verification** run on lossless data without AVIF/WebP compression artifacts.



#### [NEW] `src/data/researchLogs.ts`

* Typed collection of 4 InfoSec research entries (`0x01` through `0x04`), each with year, tag (`CVE-NOTE` / `CTF-WRITEUP` / `HARDWARE` / `CRYPTO`), bilingual abstracts (`en` / `vi`), severity/status hash, full static markdown/section body for `/logs/[slug]`, and procedural **SVG Wireframe Network/Memory Topology** coordinates for hover preview.

---

### 4. WebGL (`ogl`) Shaders, Forensic Analyzers & Motion Engine

#### [NEW] `src/shaders/voidPrism.ts` & `src/components/hud/VoidPrismCanvas.tsx`

* Fullscreen `ogl` WebGL fragment shader (`uTime`, `uResolution`, `uMouse`, `uVelocity`, `uMode`, `uReducedMotion`):
* Renders caustic prism dispersion ribbons (`#FF2A6D`, `#05D9E8`, `#7000FF`) drifting across `#040406` void (or inverted caustic linework in Forensic mode), dynamically dispersing chromatic RGB offsets proportional to damped pointer velocity (`uVelocity`).
* Wrapped in `transition:persist="void-webgl"` in `BaseLayout.astro`.
* Gracefully guards `gl` creation (safe in JSDOM/headless environments) and pauses `requestAnimationFrame` via `IntersectionObserver` + `visibilitychange`.
* Renders a single crisp static frame when `prefers-reduced-motion: reduce` is true.



#### [NEW] `src/shaders/inversionLoupe.ts` & `src/components/gallery/InversionLoupeOverlay.tsx`

* **Single-context pooled WebGL lens**:
* Uses `createImageBitmap(img, { resizeWidth: 1024 })` cached inside a `WeakMap<HTMLImageElement, WebGLTexture>` to eliminate hover-entry frame drops.
* Gallery images maintain natural aspect ratio (`width: 100%; height: auto`) so loupe UV mapping aligns 1:1 with underlying pixels.
* Falls back cleanly to a CSS `backdrop-filter: invert(1)` reticle if WebGL is unavailable.



#### [NEW] `src/forensics/pixelAnalyzer.ts`

* Pure, deterministic client-side forensic utilities (100% unit-testable in Vitest):
* `computeRgbHistogram(rgbaData)`: bins R, G, B, and Luminance channels (`0..255`).
* `extractLsbBitPlane(rgbaData)` & `decodeLsbPayload(rgbaData)`: amplifies `(channel & 1) * 255` onto an `ImageData` buffer and parses the `OV1\0` LSB stego payload string.
* `verifyBufferSha256(arrayBuffer, expectedHex)`: computes `crypto.subtle.digest('SHA-256', buffer)` in browser.



#### [NEW] `src/motion/viewportStore.ts`, `src/motion/lenisController.ts`, & `src/motion/hexScramble.ts`

* **Viewport Store**: reactive state sync (`mode: 'optic' | 'forensic'`, `locale: 'en' | 'vi'`, `reducedMotion: boolean`) with safe `window.matchMedia?.(...)` guard, persisted in `localStorage` (`ov-mode`, `ov-locale`).
* **Lenis + GSAP ScrollTrigger**: smooth scroll + subtle vertical coordinate drift across asymmetric gallery photos; clean teardown on `astro:before-swap` and re-init + `ScrollTrigger.refresh()` on `astro:page-load`.
* **Hex Scramble (`hexScramble.ts`)**: cryptographic hex (`0x4F -> char`) decode animation triggered on Research Log hover/focus; immediately sets final string without animation when `reducedMotion` is true.

---

### 5. Core UI Components & Astro Pages

#### [NEW] `src/layouts/BaseLayout.astro`

* Loads Google Fonts (`Instrument Serif`, `Cormorant Garamond`, `JetBrains Mono`, `Be Vietnam Pro`) with `display=swap`, sets SEO & OpenGraph meta, injects inline pre-hydration script + `astro:after-swap` listener so `data-mode` & `data-locale` never flicker during `ClientRouter` navigations, and mounts `VoidPrismCanvas` + `HudBar`.

#### [NEW] `src/components/hud/HudBar.tsx` & `HudBar.css`

* Minimal floating corner/top hairline telemetry bar:
* Brand mark / back-to-void anchor
* Live cursor coordinates (`X:0000 Y:0000` updated via DOM `ref` at `rAF` rate without React re-renders)
* `[ OPTIC // FORENSIC ]` toggle button (`aria-pressed`)
* `[ EN // VI ]` language switch



#### [NEW] `src/components/hero/VoidHero.astro`

* Full-viewport pitch-black canvas showcase:
* Tilted editorial SVG orbital ellipse + 4-point star flare lines intersecting oversized display serif headline (`OPTICAL` / italic `VOID`).
* Corner micro-copy anchors (`SOMEWHERE BETWEEN REALITY AND SIGNAL`, dynamic mode/GPS coords placeholder, scroll prompt).



#### [NEW] `src/components/gallery/SpatialPhotoStream.astro` & `DarkroomLightbox.tsx`

* **Spatial Gallery**: Asymmetric 12-column freeform flow (`margin-top` offsets, varying widths, `height: auto`), zero cards/borders—only `<Picture formats={['avif', 'webp']} />`, corner `+` crosshairs, `tabular-nums` EXIF telemetry (`35MM · F/1.4 · 1/500S · ISO 200`), and clickable/verifiable `SHA-256` digest line.
* **Darkroom Lightbox Modal (`DarkroomLightbox.tsx`)**:
* Accessible focus-managed fullscreen darkroom overlay (`Esc` to close, prev/next keyboard arrows).
* Live toggleable modes inside inspector:
* **ORIGINAL / X-RAY NEGATIVE / SPLIT-COMPARE SLIDER**
* **RGB / LUMINANCE HISTOGRAM** drawn from the lossless PNG plate
* **LSB STEGANOGRAPHY INSPECTOR** rendering the amplified bit-plane canvas + decoded stego JSON payload
* **LIVE SHA-256 VERIFY** hashing the fetched lossless PNG buffer in-browser





#### [NEW] `src/components/research/ResearchIndex.tsx` & `WireframeTopology.tsx`

* Unboxed horizontal hairline index rows (`0x01`, `0x02`, ...):
* Hovering or focusing reveals localized hex-scramble title decode and displays a floating crisp SVG wireframe topology diagram (`WireframeTopology.tsx`) anchored at `1px` precision.
* Clicking navigates cleanly via Astro `ClientRouter` to `/logs/[slug]` while `VoidPrismCanvas` persists seamlessly.



#### [NEW] `src/components/terminal/ContactTerminal.tsx` & `ContactTerminal.css`

* Minimal encrypted CLI footer with global `/` or `Ctrl+K` keyboard shortcut focus:
* Interactive commands & quick-action buttons: `help`, `copy pgp`, `verify fingerprint`, `mode optic|forensic`, `lang en|vi`, `send --signal`.
* Copies PGP public block to clipboard, verifies SHA-256 fingerprint match visibly, and handles static form transmission (ready for Formspree/Web3Forms endpoint placeholder or `mailto:` fallback).



#### [NEW] `src/pages/index.astro`, `src/pages/logs/[slug].astro`, & `src/pages/404.astro`

* Main portfolio index, static pre-rendered write-up pages (`getStaticPaths`), and custom Void `404` signal-lost page.

---

## Verification Plan

### Automated Verification

1. **Astro & TypeScript Check**:
```powershell
npm.cmd run check

```


2. **Unit & Component Tests (`vitest`)**:
* `tests/viewportStore.test.ts`: verifies `OPTIC` / `FORENSIC` and `EN` / `VI` state persistence, `data-mode`/`data-locale` DOM updates, and `prefers-reduced-motion` guard.
* `tests/i18n.test.ts`: verifies key parity and valid non-empty translations between `en.ts` and `vi.ts`.
* `tests/forensicInspector.test.ts`: verifies deterministic RGB histogram binning, LSB stego payload encoding/decoding roundtrip, and `hexScramble` reduced-motion immediate completion.
* `tests/components.test.tsx`: verifies `HudBar` toggles, `ResearchIndex` render, `DarkroomLightbox` keyboard `Escape` + X-Ray/LSB toggle, and `ContactTerminal` CLI commands & PGP copy.


```powershell
npm.cmd run test

```


3. **Production Static Build**:
```powershell
npm.cmd run build

```


Verify `dist/` outputs static HTML (`/index.html`, `/404.html`, `/logs/*/index.html`), `.avif`/`.webp`/`.png` image assets under `dist/_astro/`, InfinityFree-safe `.htaccess`, and `.well-known/pki-validation/README_ZEROSSL_PLACEHOLDER.txt`.

```

<ElicitationsGroup message="Bạn muốn bắt đầu triển khai bước nào tiếp theo?">
  <Elicitation label="Khởi tạo dự án & viết script tạo ảnh Steganography gốc" query="Hãy bắt đầu triển khai Bước 1 & 3: khởi tạo project Astro 5 + React 19 + OGL tại c:\Users\Hacker.Nasa\Documents\nonsense\portfolio và viết script sinh 5 bức ảnh darkroom PNG có nhúng dữ liệu LSB Steganography thật."/>
  <Elicitation label="Viết Shader WebGL (VoidPrism + InversionLoupe)" query="Hãy viết code hoàn chỉnh cho src/shaders/voidPrism.ts, VoidPrismCanvas.tsx, src/shaders/inversionLoupe.ts và InversionLoupeOverlay.tsx với fallback an toàn cho JSDOM/mobile."/>
  <Elicitation label="Viết trọn bộ giao diện & chạy kiểm thử ngay" query="Hãy triển khai toàn bộ dự án Optical Void // Forensic Darkroom Portfolio theo bản Enhanced Plan trên, chạy npm run check, npm run test và npm run build để xác minh."/>
</ElicitationsGroup>

```