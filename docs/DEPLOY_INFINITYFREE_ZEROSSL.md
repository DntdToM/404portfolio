# Deploying Optical Void Portfolio to InfinityFree + ZeroSSL

## 1. Swap Identity & Sample Assets
Before building for production, customize your identity in a single file:
- Edit `src/config/identity.ts`:
  - `handle`, `fullNamePlaceholder`, `role`
  - `locationCoords`, `domainPlaceholder`, `emailPlaceholder`
  - `formEndpointPlaceholder` (e.g., Formspree / Web3Forms endpoint; falls back to `mailto:` if left as placeholder)
  - `pgpFingerprint` & `pgpPublicKeyBlock`
- Update `site` in `astro.config.mjs` from `https://YOUR_INFINITYFREE_DOMAIN` to your actual domain.
- Replace or regenerate the 5 PNG plates in `src/assets/photos/` (if using custom plates with LSB steganography, run `npm run gen:plates` or update `src/data/generatedChecksums.ts`).

## 2. Build Pure Static Bundle
```powershell
npm.cmd run check
npm.cmd run test
npm.cmd run build
```
Everything ready for deployment is written to `dist/`:
- `dist/index.html`, `dist/404.html`, `dist/logs/*/index.html`
- `dist/_astro/*` (compressed `.avif`/`.webp` gallery derivatives + untouched lossless `.png` plates for live SHA-256 & LSB decoding)
- `dist/.htaccess`
- `dist/.well-known/pki-validation/`

## 3. Upload to InfinityFree (`404portfolio.wuaze.com/htdocs/`)
1. Open InfinityFree File Manager or connect via FTP.
2. Upload the **contents** of `dist/` directly into `/404portfolio.wuaze.com/htdocs/` (or `/htdocs/` if using a primary account root; ensure `.htaccess` is at `/404portfolio.wuaze.com/htdocs/.htaccess`).
3. Verify your homepage loads over HTTP first at `http://404portfolio.wuaze.com`, and check that `http://404portfolio.wuaze.com/non-existent-route` serves `/404.html`.

## 4. Issue & Install SSL with ZeroSSL
1. Create a free SSL certificate on ZeroSSL for `404portfolio.wuaze.com`.
2. Select **HTTP File Upload** verification and upload ZeroSSL's `.txt` file into `/404portfolio.wuaze.com/htdocs/.well-known/pki-validation/`.
3. Confirm `http://404portfolio.wuaze.com/.well-known/pki-validation/<TOKEN>.txt` returns HTTP `200 OK` (`.htaccess` already exempts `/.well-known/` from rewrites).
4. Once ZeroSSL issues the certificate, paste the **Private Key** and **Certificate (CRT)** into InfinityFree **Control Panel → SSL/TLS → Configure**.
5. After HTTPS works cleanly, uncomment the 4 HTTPS redirect lines inside `/404portfolio.wuaze.com/htdocs/.htaccess`.
