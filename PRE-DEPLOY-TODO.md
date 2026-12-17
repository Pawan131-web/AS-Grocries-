# Pre-Deployment Fixes & Checklist — Annapurna Suppliers

**Rollback Checkpoint:** `git checkout pre-deploy-check` (commit `7babc9b`)

---

## 1. BLOCKERS (Must Fix Before Going Live)

1. **Replace Placeholder Contact Email (`hello@annapurnasuppliers.example`)**
   - Update with your real business email in:
     - `annapurna-suppliers (1)/annapurna/src/App.jsx` (lines 957, 1009)
     - `annapurna-suppliers (1)/annapurna/src/storefrontData.jsx` (line 13)
     - `annapurna-suppliers (1)/annapurna/server/scripts/seed.js` (line 21)
     - Or update `contact_email` directly inside **Admin Panel → Settings**.

2. **Configure Production `server/.env` & Change Default Admin Password**
   - `server/.env` is currently set for local development (`NODE_ENV=development`, `FRONTEND_ORIGIN=http://localhost:5173`, `SEED_ADMIN_PASSWORD=AnnapurnaOwner!2026`).
   - Before going live:
     - Set `NODE_ENV=production`, `TRUST_PROXY=1`, and `FRONTEND_ORIGIN=https://yourdomain.com`.
     - Generate fresh random 64-hex secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, and `TOTP_ENC_KEY`.
     - Change the seeded Super Admin password and enable **2FA (TOTP)** in **Admin Panel → Admins & Security**.

3. **Add `/api/health` Endpoint & SPA Static Fallback**
   - `annapurna-suppliers (1)/annapurna/server/src/index.js` currently has no `/api/health` endpoint for PM2/uptime monitoring and does not serve `dist/index.html` for deep links if Express serves the frontend directly (or configure Nginx `try_files $uri /index.html;`).

4. **Add `robots.txt` and `sitemap.xml`**
   - `annapurna-suppliers (1)/annapurna/public/robots.txt` and `public/sitemap.xml` are currently missing.
   - Note: Do **not** list your hidden `ADMIN_PATH` in `robots.txt` or `sitemap.xml`.

---

## 2. WARNINGS (Should Fix Soon)

1. **Backend `npm audit` (3 Remaining Vulnerabilities)**
   - Frontend `npm audit --omit=dev` has **0 vulnerabilities**.
   - `server/` has 3 remaining advisories requiring major-version upgrades:
     - `file-type@20.3.0` (moderate) → `file-type@22.3.0`
     - `sharp@0.33.5` (high) → `sharp@0.35.6`
     - `zod@3.24.2` (high) → `zod@4.6.7`

2. **Large Bundle & Static Assets**
   - `dist/assets/index-*.js` is `594.38 kB` (`176.04 kB` gzip) because `src/data.js` bundles `kathmandu_catalog.json` as a static fallback. Dynamic-importing the fallback JSON only if `/api/products` fails will shrink the initial bundle.
   - Largest files in `public/`:
     - `/videos/ad-1.mp4` (`9.65 MB` — unoptimized original; storefront uses `/videos/ad-1-opt.mp4` `3.64 MB` / `.webm` `5.44 MB`)
     - `/Image/supplies-cut.png` (`3.19 MB`)
     - `/Image/catalog/p25_0_0000934_rosemary.png` (`2.97 MB`)

3. **SEO Meta Tags & Product JSON-LD**
   - Add `<meta name="description">`, `<link rel="canonical">`, and `<meta property="og:image">` to `annapurna-suppliers (1)/annapurna/index.html`.
   - Add `JSON-LD Product` structured data (price & availability) on product detail pages.

4. **Lint Script**
   - Root `package.json` has `dev`, `build`, and `preview`, but no ESLint `lint` script.

---

## 3. Items Only You Can Confirm
- **WhatsApp / Phone:** `+977 980-1032139` (`9779801032139`)
- **Email:** Replace `hello@annapurnasuppliers.example`
- **Address & Hours:** `Kathmandu Valley, Nepal` · `Open daily: 7:00 AM – 8:00 PM`
- **Social Links:** Facebook and Instagram currently link to `#contact`
- **Production Domain:** Exact domain for CORS, `FRONTEND_ORIGIN`, and canonical URLs
- **Catalog Prices & Stock:** Confirm the 400 imported NPR prices and default `stock: 50` values
- **Legal Pages:** Review `#terms` and `#privacy` wording
