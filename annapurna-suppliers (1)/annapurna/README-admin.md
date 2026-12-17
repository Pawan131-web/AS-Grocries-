# Annapurna Suppliers — Admin Panel & Backend Guide

This document explains how to set up, configure, run, back up, and deploy the Annapurna Suppliers MySQL 8 + Express backend and hidden React Admin Panel.

For security controls and production hardening details, see [SECURITY.md](./SECURITY.md).

---

## 1. Local Setup

### Prerequisites
- **Node.js** 20+ (tested on Node v24.18.0)
- **MySQL 8.0+** (or MariaDB/XAMPP MySQL)
- **npm** 10+

### Install Dependencies
```bash
# 1. Frontend (from annapurna/)
npm install

# 2. Backend (from annapurna/server/)
cd server
npm install
```

### Start Development Servers
Run the backend and frontend in two terminals:

```bash
# Terminal 1 — Backend API (http://localhost:4000)
cd server
npm run dev

# Terminal 2 — Storefront + Lazy Admin UI (http://localhost:5173)
npm run dev
```

Vite proxies `/api/*` and `/uploads/*` to `http://localhost:4000` automatically via `vite.config.js`.

---

## 2. Environment Variables

Copy `server/.env.example` to `server/.env` and fill in strong, unique values. **Never commit `.env` to git.**

| Variable | Purpose | Example / Notes |
| --- | --- | --- |
| `PORT` | Backend HTTP port | `4000` |
| `NODE_ENV` | Environment mode | `development` or `production` |
| `FRONTEND_ORIGIN` | Allowed CORS origin | `http://localhost:5173` (set your real HTTPS domain in prod) |
| `TRUST_PROXY` | Express `trust proxy` hop count | `0` locally, `1` behind Nginx/Cloudflare |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | MySQL connection target | `127.0.0.1`, `3306`, `annapurna_suppliers` |
| `DB_USER`, `DB_PASSWORD` | App runtime DB user (least privilege) | Only `SELECT, INSERT, UPDATE, DELETE` on `annapurna_suppliers` |
| `DB_MIGRATE_USER`, `DB_MIGRATE_PASSWORD` | Migration DB user | Used only by `npm run migrate` (DDL privileges) |
| `JWT_ACCESS_SECRET` | Signs 15-min access tokens | 32+ random bytes (`openssl rand -hex 32`) |
| `JWT_REFRESH_SECRET` | Signs 12-hour rotating refresh tokens | 32+ random bytes (different from access secret) |
| `COOKIE_SECRET` | Signs cookies | 32+ random bytes |
| `TOTP_ENC_KEY` | AES-256-GCM key for TOTP secrets | **64 hex characters** (`openssl rand -hex 32`) |
| `ADMIN_PATH` | Hidden frontend route | `/ctrl-k9m4x7q2p8v1` (customize with random chars) |
| `ADMIN_API_PREFIX` | Hidden backend API prefix | `/api/ctrl-k9m4x7q2p8v1` |
| `ADMIN_GATE` | Optional pre-login secret gate | `off` or `on` |
| `ADMIN_GATE_SECRET` | Secret phrase if `ADMIN_GATE=on` | Long random passphrase |
| `ADMIN_ALLOWED_IPS` | Optional comma-separated IP allowlist | Leave empty for any IP, or e.g. `203.0.113.10` |
| `SEED_ADMIN_NAME` | First super admin display name | `Annapurna Owner` |
| `SEED_ADMIN_EMAIL` | First super admin login email | `owner@annapurnasuppliers.example` |
| `SEED_ADMIN_PASSWORD` | First super admin password | **12+ characters**, mixed case, number, symbol |

### Frontend Build Env (optional, in `annapurna/.env`)
If you customize `ADMIN_PATH` or `ADMIN_API_PREFIX`, set the matching Vite variables before running `npm run build`:
```env
VITE_ADMIN_PATH=/ctrl-your-random-12chars
VITE_ADMIN_API_PREFIX=/api/ctrl-your-random-12chars
```

---

## 3. Running Migrations & Creating the First Admin

1. Create the MySQL database and least-privilege users:
```sql
CREATE DATABASE IF NOT EXISTS annapurna_suppliers CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- App user: NO DROP, GRANT, FILE, or ALTER; append-only audit_logs enforced below
CREATE USER IF NOT EXISTS 'annapurna_app'@'localhost' IDENTIFIED BY 'STRONG_APP_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON annapurna_suppliers.* TO 'annapurna_app'@'localhost';
REVOKE UPDATE, DELETE ON annapurna_suppliers.audit_logs FROM 'annapurna_app'@'localhost';

-- Migration user: used only during migrations
CREATE USER IF NOT EXISTS 'annapurna_migrator'@'localhost' IDENTIFIED BY 'STRONG_MIGRATOR_PASSWORD';
GRANT ALL PRIVILEGES ON annapurna_suppliers.* TO 'annapurna_migrator'@'localhost';
FLUSH PRIVILEGES;
```

2. Run migrations (creates all 17 `utf8mb4` tables):
```bash
cd server
npm run migrate
```

3. Seed the first `super_admin` (from `SEED_ADMIN_*` in `server/.env`) plus your real products, categories, banners, and site settings:
```bash
npm run seed
```

---

## 4. Enabling 2FA (TOTP)

Every admin account is required to use TOTP two-factor authentication (Google Authenticator, 1Password, or Authy):
1. Navigate to your hidden admin URL (e.g. `http://localhost:5173/ctrl-k9m4x7q2p8v1`).
2. Sign in with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.
3. On first login, the panel displays a **QR code** and a list of **one-time backup codes**.
4. Scan the QR code in your authenticator app, save the backup codes in a secure password manager, and enter the 6-digit code to activate 2FA.

---

## 5. Changing the Hidden Admin Path

> **Note:** The hidden URL path is an extra obscurity layer on top of authentication, RBAC, 2FA, and CSRF protection—never a replacement for them. Guessable paths (`/admin`, `/wp-admin`, `/login`) always return `404`.

To change the path:
1. Choose a new random path, e.g. `/ctrl-x8p3m9q1z4w7`.
2. Update `ADMIN_PATH` and `ADMIN_API_PREFIX` in `server/.env`.
3. Update `VITE_ADMIN_PATH` and `VITE_ADMIN_API_PREFIX` in `.env` (project root).
4. Rebuild the frontend (`npm run build`) and restart the backend (`npm start`).
5. **Do not** add `Disallow` for this path in `robots.txt` (that would expose it). Admin responses already send `X-Robots-Tag: noindex, nofollow`.

---

## 6. Database Backups & Restore

### Automated Daily Backup
`server/scripts/backup.js` runs `mysqldump`, compresses the output with gzip (`.sql.gz`), and prunes backups older than **14 days**.

```bash
cd server
npm run backup
```
Schedule this via Windows Task Scheduler or Linux `cron` (e.g. daily at `02:00`):
```cron
0 2 * * * cd /path/to/annapurna/server && /usr/bin/node scripts/backup.js >> /var/log/annapurna-backup.log 2>&1
```

### Restore Procedure
```bash
# 1. Decompress the target backup
gunzip -k server/backups/annapurna_YYYY-MM-DD_HH-mm-ss.sql.gz

# 2. Restore into MySQL
mysql -u annapurna_migrator -p annapurna_suppliers < server/backups/annapurna_YYYY-MM-DD_HH-mm-ss.sql

# 3. Remove the uncompressed .sql file when finished
```

---

## 7. Running Tests & Security Checks

```bash
# Backend security & functional tests (login, 2FA, RBAC, SQLi, XSS, IDOR, uploads, rate limit, CSRF, price tampering)
cd server
npm test

# Dependency vulnerability audit
npm audit --omit=dev
```

---

## 8. Production Deployment Checklist

- [ ] Set `NODE_ENV=production`, `TRUST_PROXY=1`, and your real `FRONTEND_ORIGIN=https://yourdomain.com`.
- [ ] Generate fresh random secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, and 64-hex `TOTP_ENC_KEY`.
- [ ] Enable HTTPS (TLS 1.2+) via Nginx/Caddy/Cloudflare so `Secure` cookies and HSTS work properly.
- [ ] Bind MySQL to `127.0.0.1` only (never expose port `3306` to the public internet).
- [ ] Run the Node.js server under a non-root OS user (`systemd` / PM2).
- [ ] Enable a host firewall (`ufw` allowing only `80`, `443`, and `SSH`) and `fail2ban`.
- [ ] Configure daily `npm run backup` cron/task and verify a test restore.
- [ ] Keep OS, Node.js, MySQL, and npm dependencies updated.
