# Pre-Deployment Checklist — Annapurna Suppliers

**Rollback Checkpoint:** `git checkout pre-deploy-check` (commit `7babc9b`)

---

## 1. Remaining Before Going Live (Needs Client Info / Server Setup)

1. **Replace Placeholder Contact Email (`hello@annapurnasuppliers.example`)**
   - Update with the client's real business email in:
     - `annapurna-suppliers (1)/annapurna/src/App.jsx`
     - `annapurna-suppliers (1)/annapurna/src/storefrontData.jsx`
     - `annapurna-suppliers (1)/annapurna/server/scripts/seed.js`
     - Or update `contact_email` directly inside **Admin Panel → Settings**.

2. **Configure Production `server/.env` & Admin Security**
   - Set `NODE_ENV=production`, `TRUST_PROXY=1`, and `FRONTEND_ORIGIN=https://<client-domain>`.
   - Generate fresh random 64-hex secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, and `TOTP_ENC_KEY`.
   - Change the seeded Super Admin password (`AnnapurnaOwner!2026`) and enable **2FA (TOTP)** in **Admin Panel → Admins & Security**.
   - Add `<link rel="canonical" href="https://<client-domain>">` to `index.html` once the domain is finalized.

3. **Items Only the Client Can Confirm**
   - **WhatsApp / Phone:** `+977 980-1032139` (`9779801032139`)
   - **Email:** Replace `hello@annapurnasuppliers.example`
   - **Address & Hours:** `Kathmandu Valley, Nepal` · `Open daily: 7:00 AM – 8:00 PM`
   - **Social Links:** Facebook and Instagram currently link to `#contact`
   - **Production Domain:** Exact domain for CORS, `FRONTEND_ORIGIN`, and canonical URLs
   - **Catalog Prices & Stock:** Confirm the 400 imported NPR prices and default `stock: 50` values
   - **Legal Pages:** Review `#terms` and `#privacy` wording

---

## 2. Optional Maintenance (Non-Blocking)

1. **Backend `npm audit` (3 Advisories Requiring Major Upgrades)**
   - Frontend `npm audit --omit=dev` has **0 vulnerabilities**.
   - `server/`: `file-type@20.3.0` → `22.3.0`, `sharp@0.33.5` → `0.35.6`, `zod@3.24.2` → `4.6.7`.
2. **Lint Script**
   - Root `package.json` has `dev`, `build`, and `preview`, without an ESLint `lint` script.

---

## 3. Completed Technical Fixes

- [x] **Health Endpoint & SPA Fallback:** Added `GET /api/health` (DB + uptime check) and production `dist/` static + SPA fallback in `server/src/index.js`.
- [x] **SEO & Discovery:** Added `public/robots.txt`, `public/sitemap.xml` (without `ADMIN_PATH`), meta description & Open Graph tags in `index.html`, per-route document titles, and `JSON-LD Product` structured data on product pages.
- [x] **Performance & Assets:** Added Vite `manualChunks` splitting (`index-*.js` ~`299 kB` / `76 kB` gzip), converted home PNGs and all `400` catalog images to WebP, replaced default-image placeholders, and removed all `Kathmandu Suppliers` text/watermarks.
- [x] **Storefront UX:** Added 24/page pagination, instant WhatsApp redirect (`Order on WhatsApp`), mobile horizontal overflow lock, scroll-to-top on refresh/logo click, and smooth scroll-reveal animations.
