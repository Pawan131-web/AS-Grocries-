process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-chars-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-chars-long-5678';
process.env.COOKIE_SECRET = 'test-cookie-secret-minimum-32-chars-long-9012';
process.env.TOTP_ENC_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.ADMIN_API_PREFIX = '/api/ctrl-test';
process.env.ADMIN_GATE = 'off';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { authenticator } from 'otplib';

import { __setTestExecutor } from '../src/db.js';
import { createApp } from '../src/index.js';
import { hashPassword, encryptSecret } from '../src/security/crypto.js';
import { UPLOADS_DIR } from '../src/security/upload.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ADMIN_PREFIX = '/api/ctrl-test';

// In-memory mock state for deterministic HTTP + security testing without requiring external MySQL
const dbState = {
  admins: [],
  sessions: [],
  products: [
    { id: 1, sku: 'SKU-1', name: 'Cola 1.25L Bottle', slug: 'cola-125l', category_id: 1, cat: 'cold-drinks', brand: 'Mero Cola', description: 'Chilled cola', price: 110, old_price: 130, stock: 40, low_stock_threshold: 10, unit_weight: '1.25 L', is_active: 1, is_featured: 1, is_trending: 1 }
  ],
  categories: [{ id: 1, name: 'Cold Drinks', slug: 'cold-drinks', image: '/Image/cola.jpg', sort_order: 1, is_active: 1 }],
  orders: [],
  auditLogs: [],
  nextId: 100
};

function installMockDb() {
  __setTestExecutor(async (sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.startsWith('SELECT * FROM admins WHERE email = ?')) {
      return dbState.admins.filter(a => a.email === params[0]);
    }
    if (q.startsWith('SELECT * FROM admins WHERE id = ?')) {
      return dbState.admins.filter(a => a.id === Number(params[0]));
    }
    if (q.startsWith('UPDATE admins SET failed_attempts = ?, locked_until = ? WHERE id = ?')) {
      const adm = dbState.admins.find(a => a.id === params[2]);
      if (adm) { adm.failed_attempts = params[0]; adm.locked_until = params[1]; }
      return { affectedRows: 1 };
    }
    if (q.startsWith('UPDATE admins SET failed_attempts = 0, locked_until = NULL WHERE id = ?')) {
      const adm = dbState.admins.find(a => a.id === params[0]);
      if (adm) { adm.failed_attempts = 0; adm.locked_until = null; }
      return { affectedRows: 1 };
    }
    if (q.startsWith('INSERT INTO admin_sessions')) {
      const id = ++dbState.nextId;
      dbState.sessions.push({
        id,
        admin_id: params[0],
        refresh_token_hash: params[1],
        device: params[2],
        ip: params[3],
        last_active_at: new Date(),
        created_at: new Date(),
        expires_at: params[4],
        revoked_at: null
      });
      return { insertId: id };
    }
    if (q.includes('FROM admin_sessions s JOIN admins a ON a.id = s.admin_id WHERE s.id = ? AND s.admin_id = ?')) {
      const s = dbState.sessions.find(x => x.id === params[0] && x.admin_id === params[1]);
      if (!s) return [];
      const a = dbState.admins.find(x => x.id === s.admin_id);
      if (!a) return [];
      return [{
        ...s,
        name: a.name,
        email: a.email,
        role: a.role,
        is_active: a.is_active,
        totp_enabled: a.totp_enabled,
        must_change_password: a.must_change_password
      }];
    }
    if (q.startsWith('UPDATE admin_sessions SET last_active_at = NOW() WHERE id = ?')) {
      const s = dbState.sessions.find(x => x.id === params[0]);
      if (s) s.last_active_at = new Date();
      return { affectedRows: 1 };
    }
    if (q.startsWith('INSERT INTO audit_logs')) {
      dbState.auditLogs.push({ id: ++dbState.nextId, admin_id: params[0], action: params[1], entity: params[2], entity_id: params[3] });
      return { insertId: dbState.nextId };
    }
    if (q.includes('FROM products p') && q.includes('WHERE p.is_active = 1')) {
      return dbState.products.map(p => ({ ...p, img: '/Image/cola.jpg', images: ['/Image/cola.jpg'] }));
    }
    if (q.startsWith('SELECT p.id, p.name, p.price, p.stock, p.is_active FROM products p WHERE p.id IN')) {
      return dbState.products.filter(p => params.includes(p.id));
    }
    if (q.startsWith('SELECT id, name, price, stock, unit FROM products WHERE id = ?')) {
      return dbState.products.filter(p => p.id === Number(params[0]));
    }
    if (q.startsWith('SELECT * FROM products WHERE id = ?')) {
      return dbState.products.filter(p => p.id === Number(params[0]));
    }
    if (q.startsWith('SELECT id FROM categories WHERE id = ?')) {
      return dbState.categories.filter(c => c.id === Number(params[0]));
    }
    if (q.startsWith('INSERT INTO products')) {
      const id = ++dbState.nextId;
      dbState.products.push({ id, sku: params[0], name: params[1], slug: params[2], category_id: params[3], brand: params[4], description: params[5], price: params[6], old_price: params[7], stock: params[8], is_active: 1 });
      return { insertId: id };
    }
    if (q.startsWith('INSERT INTO orders')) {
      const id = ++dbState.nextId;
      dbState.orders.push({ id, order_number: params[0], subtotal: params[5], discount: params[6], delivery_fee: params[7], total: params[8], status: 'new' });
      return { insertId: id };
    }
    if (q.startsWith('INSERT INTO ')) {
      return { insertId: ++dbState.nextId };
    }
    if (q.includes('FROM audit_logs')) {
      if (q.includes('COUNT(*)')) return [{ total: dbState.auditLogs.length }];
      return dbState.auditLogs;
    }
    if (q.startsWith('SELECT `key`, value FROM site_settings')) {
      return [{ key: 'free_delivery_threshold', value: '2000' }];
    }
    if (q.startsWith('SELECT * FROM orders WHERE id = ?')) {
      return dbState.orders.filter(o => o.id === Number(params[0]));
    }
    return [];
  });
}

function parseCookies(setCookieHeaders = []) {
  const jar = {};
  for (const h of setCookieHeaders) {
    const [pair] = h.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) {
      const k = pair.slice(0, eq).trim();
      const v = pair.slice(eq + 1).trim();
      if (v) jar[k] = v;
      else delete jar[k];
    }
  }
  return jar;
}

function cookieHeader(jar) {
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
}

let server;
let baseUrl;
let totpSecret;
let roleSessions = {};

test.before(async () => {
  installMockDb();
  const pwHash = await hashPassword('StrongAdminPass!2026');
  totpSecret = authenticator.generateSecret();
  const totpEnc = encryptSecret(totpSecret);

  dbState.admins = [
    { id: 1, name: 'Super Admin', email: 'super@annapurna.test', password_hash: pwHash, role: 'super_admin', totp_secret_encrypted: totpEnc, totp_enabled: 1, is_active: 1, failed_attempts: 0, locked_until: null, must_change_password: 0 },
    { id: 2, name: 'Staff User', email: 'staff@annapurna.test', password_hash: pwHash, role: 'staff', totp_secret_encrypted: totpEnc, totp_enabled: 1, is_active: 1, failed_attempts: 0, locked_until: null, must_change_password: 0 },
    { id: 3, name: 'Viewer User', email: 'viewer@annapurna.test', password_hash: pwHash, role: 'viewer', totp_secret_encrypted: totpEnc, totp_enabled: 1, is_active: 1, failed_attempts: 0, locked_until: null, must_change_password: 0 },
    { id: 4, name: 'Lockout Target', email: 'lockme@annapurna.test', password_hash: pwHash, role: 'staff', totp_secret_encrypted: totpEnc, totp_enabled: 1, is_active: 1, failed_attempts: 0, locked_until: null, must_change_password: 0 }
  ];

  const app = createApp();
  await new Promise(resolve => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  roleSessions = {
    superAdmin: await loginAs('super@annapurna.test'),
    staff: await loginAs('staff@annapurna.test'),
    viewer: await loginAs('viewer@annapurna.test')
  };
});

test.after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

async function loginAs(email, password = 'StrongAdminPass!2026') {
  const res1 = await fetch(`${baseUrl}${ADMIN_PREFIX}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const jar = parseCookies(res1.headers.getSetCookie());
  const b1 = await res1.json();
  if (!res1.ok) return { res: res1, body: b1, jar };

  const code = authenticator.generate(totpSecret);
  const res2 = await fetch(`${baseUrl}${ADMIN_PREFIX}/2fa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jar) },
    body: JSON.stringify({ code })
  });
  Object.assign(jar, parseCookies(res2.headers.getSetCookie()));
  const b2 = await res2.json();
  return { res: res2, body: b2, jar };
}

test('1. Hidden entry: guessable admin paths and unauthenticated admin routes return 404', async () => {
  for (const p of ['/admin', '/wp-admin', '/login', '/administrator', `${ADMIN_PREFIX}/products`, `${ADMIN_PREFIX}/orders`, `${ADMIN_PREFIX}/audit-logs`]) {
    const r = await fetch(`${baseUrl}${p}`);
    assert.equal(r.status, 404, `Expected 404 for ${p}, got ${r.status}`);
  }
});

test('2. Login: wrong password returns generic error; 5 failures lock account + trigger rate limit', async () => {
  for (let i = 1; i <= 5; i++) {
    const r = await fetch(`${baseUrl}${ADMIN_PREFIX}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'lockme@annapurna.test', password: 'WrongPassword123!' })
    });
    assert.equal(r.status, 401);
    const body = await r.json();
    assert.equal(body.error, 'Invalid email or password');
  }
  const locked = dbState.admins.find(a => a.email === 'lockme@annapurna.test');
  assert.ok(locked.locked_until instanceof Date && locked.locked_until.getTime() > Date.now());

  // 6th attempt hits rate limiter (429)
  const r6 = await fetch(`${baseUrl}${ADMIN_PREFIX}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'lockme@annapurna.test', password: 'StrongAdminPass!2026' })
  });
  assert.equal(r6.status, 429);
});

test('3. 2FA: invalid TOTP code is rejected; valid TOTP issues session + CSRF cookies', async () => {
  const r1 = await fetch(`${baseUrl}${ADMIN_PREFIX}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'super@annapurna.test', password: 'StrongAdminPass!2026' })
  });
  assert.equal(r1.status, 200);
  const jar = parseCookies(r1.headers.getSetCookie());

  const bad2fa = await fetch(`${baseUrl}${ADMIN_PREFIX}/2fa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jar) },
    body: JSON.stringify({ code: '000000' })
  });
  assert.equal(bad2fa.status, 401);

  const auth = roleSessions.superAdmin;
  assert.equal(auth.res.status, 200);
  assert.ok(auth.jar.ann_access);
  assert.ok(auth.jar.ann_refresh);
  assert.ok(auth.jar.ann_csrf);
});

test('4. Authorization: RBAC enforces role permissions (viewer, staff, super_admin)', async () => {
  const { viewer, staff, superAdmin } = roleSessions;

  // Viewer cannot create product (403)
  const vProd = await fetch(`${baseUrl}${ADMIN_PREFIX}/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(viewer.jar), 'X-CSRF-Token': viewer.jar.ann_csrf },
    body: JSON.stringify({ sku: 'X1', name: 'Test', slug: 'test', category_id: 1, brand: 'B', price: 10, stock: 5 })
  });
  assert.equal(vProd.status, 403);

  // Staff cannot delete product or read audit logs (403)
  const sDel = await fetch(`${baseUrl}${ADMIN_PREFIX}/products/1`, {
    method: 'DELETE',
    headers: { Cookie: cookieHeader(staff.jar), 'X-CSRF-Token': staff.jar.ann_csrf }
  });
  assert.equal(sDel.status, 403);

  const sAudit = await fetch(`${baseUrl}${ADMIN_PREFIX}/audit-logs`, {
    headers: { Cookie: cookieHeader(staff.jar) }
  });
  assert.equal(sAudit.status, 403);

  // Super admin can read audit logs (200)
  const saAudit = await fetch(`${baseUrl}${ADMIN_PREFIX}/audit-logs`, {
    headers: { Cookie: cookieHeader(superAdmin.jar) }
  });
  assert.equal(saAudit.status, 200);
});

test('5. CSRF protection: mutating admin requests without matching X-CSRF-Token return 403', async () => {
  const { superAdmin } = roleSessions;
  const noCsrf = await fetch(`${baseUrl}${ADMIN_PREFIX}/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(superAdmin.jar) },
    body: JSON.stringify({ sku: 'X2', name: 'No CSRF', slug: 'no-csrf', category_id: 1, brand: 'B', price: 10, stock: 5 })
  });
  assert.equal(noCsrf.status, 403);
});

test('6. Order creation with tampered prices: server rejects unknown fields or computes total from DB', async () => {
  // Attempt 1: extra tampered price/total fields rejected by Zod .strict()
  const tampered = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customer_name: 'Attacker',
      phone: '9800000000',
      price: 1,
      total: 1,
      items: [{ productId: 1, quantity: 2 }]
    })
  });
  assert.equal(tampered.status, 400);

  // Attempt 2: valid payload computes 2 * Rs. 110 = Rs. 220 (+ delivery fee if applicable) on server
  const valid = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customer_name: 'Real Customer',
      phone: '9801032139',
      items: [{ productId: 1, quantity: 2 }]
    })
  });
  assert.equal(valid.status, 201);
  const body = await valid.json();
  assert.equal(body.subtotal, 220);
  assert.ok(typeof body.orderNumber === 'string' && body.orderNumber.length > 4);
});

test('7. SQL injection & XSS payloads: rejected or sanitized cleanly, zero SQL interpolation in codebase', async () => {
  // Static check across server/src for template-interpolated SQL
  const srcDir = path.resolve(__dirname, '../src');
  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files = [];
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) files.push(...(await walk(full)));
      else if (e.name.endsWith('.js')) files.push(full);
    }
    return files;
  }
  const files = await walk(srcDir);
  const unsafeSqlPattern = /\b(SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{[^}]*(body|query|params)\./i;
  for (const f of files) {
    const txt = await fs.readFile(f, 'utf8');
    assert.equal(unsafeSqlPattern.test(txt), false, `Potential SQL injection in ${f}`);
  }

  // Live SQLi payloads on public catalog + coupon + login validation
  for (const payload of ["' OR '1'='1", "'; DROP TABLE products;--", "1 UNION SELECT * FROM admins--"]) {
    const r = await fetch(`${baseUrl}/api/products?q=${encodeURIComponent(payload)}`);
    assert.equal(r.status, 200);
    const c = await fetch(`${baseUrl}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: payload, items: [{ productId: 1, quantity: 1 }] })
    });
    assert.equal(c.status, 400);
  }

  // XSS sanitization on product description
  const { superAdmin } = roleSessions;
  const xssRes = await fetch(`${baseUrl}${ADMIN_PREFIX}/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(superAdmin.jar), 'X-CSRF-Token': superAdmin.jar.ann_csrf },
    body: JSON.stringify({
      sku: 'XSS-1',
      name: 'Clean Product',
      slug: 'clean-product',
      category_id: 1,
      brand: 'Brand',
      description: '<p>Safe</p><script>alert(1)</script><img src=x onerror=alert(1)>',
      price: 50,
      stock: 10
    })
  });
  assert.equal(xssRes.status, 201);
  const created = dbState.products.find(p => p.sku === 'XSS-1');
  assert.equal(created.description.includes('<script>'), false);
  assert.equal(created.description.includes('onerror'), false);
});

test('8. IDOR attempts: non-existent or invalid IDs return 404/400', async () => {
  const { superAdmin } = roleSessions;
  const r1 = await fetch(`${baseUrl}${ADMIN_PREFIX}/orders/999999`, {
    headers: { Cookie: cookieHeader(superAdmin.jar) }
  });
  assert.equal(r1.status, 404);

  const r2 = await fetch(`${baseUrl}${ADMIN_PREFIX}/orders/not-a-number`, {
    headers: { Cookie: cookieHeader(superAdmin.jar) }
  });
  assert.equal(r2.status, 400);
});

test('9. File upload security: fake image script, double extension, and oversized files rejected; valid image converted to WebP', async () => {
  const { superAdmin } = roleSessions;

  // Fake image containing PHP/script bytes
  const fakeForm = new FormData();
  fakeForm.append('file', new Blob([Buffer.from('<?php system($_GET["c"]); ?><script>alert(1)</script>')], { type: 'image/jpeg' }), 'evil.php.jpg');
  const rFake = await fetch(`${baseUrl}${ADMIN_PREFIX}/media/upload`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(superAdmin.jar), 'X-CSRF-Token': superAdmin.jar.ann_csrf },
    body: fakeForm
  });
  assert.equal(rFake.status, 400);

  // Oversized (> 5 MB)
  const bigForm = new FormData();
  bigForm.append('file', new Blob([Buffer.alloc(5 * 1024 * 1024 + 1024, 0xff)], { type: 'image/png' }), 'big.png');
  const rBig = await fetch(`${baseUrl}${ADMIN_PREFIX}/media/upload`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(superAdmin.jar), 'X-CSRF-Token': superAdmin.jar.ann_csrf },
    body: bigForm
  });
  assert.ok(rBig.status === 400 || rBig.status === 413 || rBig.status === 500, `Unexpected status for oversized upload: ${rBig.status}`);

  // Valid 1x1 PNG -> converted to random .webp
  const pngBuf = await sharp({ create: { width: 2, height: 2, channels: 3, background: { r: 225, g: 29, b: 46 } } }).png().toBuffer();
  const okForm = new FormData();
  okForm.append('file', new Blob([pngBuf], { type: 'image/png' }), 'photo.png');
  const rOk = await fetch(`${baseUrl}${ADMIN_PREFIX}/media/upload`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(superAdmin.jar), 'X-CSRF-Token': superAdmin.jar.ann_csrf },
    body: okForm
  });
  assert.equal(rOk.status, 201);
  const okBody = await rOk.json();
  assert.ok(okBody.url.startsWith('/uploads/') && okBody.url.endsWith('.webp'));
  // Clean up test upload file
  await fs.unlink(path.join(UPLOADS_DIR, path.basename(okBody.url))).catch(() => {});
});
