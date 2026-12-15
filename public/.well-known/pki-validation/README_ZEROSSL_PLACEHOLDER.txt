ZeroSSL HTTP File Validation Directory
=====================================

When issuing a free SSL certificate on ZeroSSL for your InfinityFree domain:
1. Choose "HTTP File Upload" verification in ZeroSSL.
2. Download the validation `.txt` file provided by ZeroSSL (for example: `A1B2C3D4E5F6.txt`).
3. Upload that `.txt` file into `htdocs/.well-known/pki-validation/` on InfinityFree (or place it inside `public/.well-known/pki-validation/` before running `npm run build`).
4. Verify in your browser that `http://YOUR_INFINITYFREE_DOMAIN/.well-known/pki-validation/<FILENAME>.txt` loads with HTTP 200.
5. Complete ZeroSSL verification, then install the generated Certificate + Private Key inside the InfinityFree Control Panel (SSL/TLS section).

Note: `public/.htaccess` explicitly excludes `/.well-known/pki-validation/` from HTTPS redirects and rewrite rules.
