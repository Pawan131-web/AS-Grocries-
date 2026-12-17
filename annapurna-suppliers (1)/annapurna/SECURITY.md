# Annapurna Suppliers — Security Architecture & Deployment Checklist

## 1. Authentication & Session Security
- **Password hashing:** `argon2id` (`memoryCost: 65536`, `timeCost: 3`) via `server/src/security/crypto.js`. Plain passwords are never stored or logged.
- **Password policy:** Minimum 12 characters, mixed uppercase/lowercase + number/symbol, plus common/compromised password check.
- **Enumeration resistance:** Login always returns `"Invalid email or password"`, uses a dummy `argon2.verify` when the email does not exist, and adds a constant delay (`120ms`).
- **Brute-force protection:** IP rate limiter (15 / 15 min) + per-IP-and-email rate limiter (5 / 15 min) + 15-minute account lock after 5 failed attempts, all recorded in `audit_logs`.
- **Two-Factor Authentication (TOTP):** Required for every admin (`otplib` + QR setup + 8 SHA-256 hashed one-time backup codes). TOTP secrets are encrypted at rest with AES-256-GCM (`TOTP_ENC_KEY`).
- **Sessions:** 15-minute JWT access token + 12-hour rotating refresh token stored in `httpOnly`, `SameSite=Strict`, `Secure` (in production) cookies. Never stored in `localStorage`. Enforces 30-minute idle timeout, 12-hour absolute timeout, reuse detection (revokes all sessions on replay), and "Log out of all devices".
- **Password reset:** No public reset form. Only a `super_admin` can generate a single-use 15-minute reset link.
- **Re-authentication:** Dangerous actions (delete product, change admin roles/status, change settings, export customers) require re-entering the current admin's password.

## 2. SQL Injection, XSS & Input Validation
- **100% parameterized queries:** Every query uses `mysql2` prepared statements (`pool.execute(sql, params)`). Sort and filter columns are strictly whitelisted.
- **Input validation:** Every request body is validated with `zod` `.strict()` schemas rejecting unknown fields (no mass assignment).
- **XSS & CSP:** Product descriptions are sanitized with `isomorphic-dompurify`. `helmet` sets strict Content-Security-Policy headers.

## 3. Access Control & Hidden Entry
- **Server-side RBAC:** Every admin route checks authentication (`requireAdmin`) and role permissions (`requirePerm` mapped in `server/src/security/permissions.js`: `super_admin`, `manager`, `staff`, `viewer`).
- **404 masking:** Unauthenticated requests to hidden admin API routes return `404 Not Found` (not `403`). Guessable paths (`/admin`, `/wp-admin`, `/login`, `/administrator`) return `404`.
- **Hidden entry:** Configurable `ADMIN_PATH` and `ADMIN_API_PREFIX`, `X-Robots-Tag: noindex, nofollow`, optional 10-minute `ADMIN_GATE=on` secret gate, and optional `ADMIN_ALLOWED_IPS` allowlist.
- **Important note:** Hiding the admin URL path is obscurity on top of real authentication — never a replacement for `argon2id`, TOTP 2FA, `httpOnly` sessions, and server-side RBAC.

## 4. Hardening, Uploads & Audit Log
- `helmet`, `hpp`, strict `cors` (`FRONTEND_ORIGIN`), `100kb` JSON body limit, global rate limiting, HTTPS redirect + HSTS in production, `X-CSRF-Token` double-submit validation.
- **Uploads (`server/src/security/upload.js`):** Checks real magic bytes via `file-type` (JPEG, PNG, WebP only), 5 MB limit, strips EXIF and converts to `.webp` via `sharp`, saves with random hex filename outside `src/`.
- **Append-only audit logs:** All logins, failures, logouts, creates, updates, deletes, status changes, and settings changes are logged to `audit_logs` with `admin_id`, `ip`, `user_agent`, and `before_json`/`after_json`.

## 5. Least-Privilege MySQL User Setup
Run these SQL commands as `root` when provisioning production MySQL:
```sql
CREATE USER 'annapurna_app'@'127.0.0.1' IDENTIFIED BY 'STRONG_RANDOM_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON annapurna_suppliers.* TO 'annapurna_app'@'127.0.0.1';
-- Keep audit_logs append-only for the app user:
REVOKE UPDATE, DELETE ON annapurna_suppliers.audit_logs FROM 'annapurna_app'@'127.0.0.1';
FLUSH PRIVILEGES;
```

## 6. Deployment Checklist
- [ ] Set `NODE_ENV=production` and strong 64-char hex secrets in `server/.env`
- [ ] Terminate TLS (HTTPS) via Nginx/Caddy with HSTS enabled (`TRUST_PROXY=1`)
- [ ] Bind MySQL to `127.0.0.1` only (block port `3306` in firewall)
- [ ] Run Node.js under a dedicated non-root system user
- [ ] Enable `fail2ban` for SSH and Nginx rate-limit logs
- [ ] Schedule daily `npm run backup` cron job (14-day compressed retention)
- [ ] Keep OS, Node.js, and npm dependencies updated
