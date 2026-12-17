import express from 'express';
import { z } from 'zod';
import { query, queryOne, withTransaction } from '../db.js';
import { requireAdmin, requirePerm, csrfProtect, verifyReauth } from '../security/auth.js';
import { parseBody } from '../security/validate.js';
import { writeAudit } from '../security/audit.js';
import { hashPassword, validateStrongPassword, randomToken, sha256 } from '../security/crypto.js';
import { registerAdminStream } from '../events.js';

const router = express.Router();
router.use(requireAdmin);

// SSE real-time notifications stream (GET, before csrfProtect)
router.get('/events', requirePerm('orders:read'), (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write('event: connected\ndata: {"ok":true}\n\n');
  registerAdminStream(res);
});

router.use(csrfProtect);

const orderStatusSchema = z.object({
  status: z.enum(['new', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled', 'returned']),
  cancel_reason: z.string().trim().max(255).optional().default(''),
  admin_note: z.string().trim().max(500).optional()
}).strict();

const couponSchema = z.object({
  code: z.string().trim().min(2).max(60),
  type: z.enum(['percent', 'fixed']),
  value: z.coerce.number().positive().max(100000),
  min_order: z.coerce.number().min(0).max(1000000).default(0),
  starts_at: z.string().nullable().optional(),
  ends_at: z.string().nullable().optional(),
  usage_limit: z.coerce.number().int().positive().nullable().optional(),
  is_active: z.boolean().default(true)
}).strict();

const bannerSchema = z.object({
  title: z.string().trim().min(2).max(180),
  subtitle: z.string().trim().max(255).optional().default(''),
  image: z.string().trim().min(1).max(500),
  cta_text: z.string().trim().max(80).default('Shop Now'),
  cta_link: z.string().trim().max(200).default('#products'),
  sort_order: z.coerce.number().int().min(0).max(100).default(0),
  tint: z.string().trim().max(30).default('#FFFFFF'),
  is_active: z.boolean().default(true),
  starts_at: z.string().nullable().optional(),
  ends_at: z.string().nullable().optional()
}).strict();

const createAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(190),
  password: z.string().min(12).max(128),
  role: z.enum(['super_admin', 'manager', 'staff', 'viewer']),
  must_change_password: z.boolean().default(true)
}).strict();

const updateAdminSchema = z.object({
  role: z.enum(['super_admin', 'manager', 'staff', 'viewer']).optional(),
  is_active: z.boolean().optional(),
  must_change_password: z.boolean().optional(),
  password: z.string().min(1)
}).strict();

const updateSettingsSchema = z.object({
  settings: z.record(z.string().max(100), z.string().max(4000)),
  password: z.string().min(1)
}).strict();

function toCsv(headers, rows) {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
}

// 1. Orders
router.get('/orders', requirePerm('orders:read'), async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const area = typeof req.query.area === 'string' ? req.query.area.trim() : '';
    const source = typeof req.query.source === 'string' ? req.query.source.trim() : '';
    const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
    const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    const where = ['1=1'];
    const params = [];
    if (q) {
      where.push('(order_number LIKE ? OR customer_name LIKE ? OR phone LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (status) { where.push('status = ?'); params.push(status); }
    if (area) { where.push('area = ?'); params.push(area); }
    if (source) { where.push('source = ?'); params.push(source); }
    if (from) { where.push('DATE(created_at) >= ?'); params.push(from); }
    if (to) { where.push('DATE(created_at) <= ?'); params.push(to); }

    const countRow = await queryOne(`SELECT COUNT(*) AS total FROM orders WHERE ${where.join(' AND ')}`, params);
    const rows = await query(
      `SELECT id, order_number, customer_name, phone, address, area, subtotal, discount, delivery_fee, total, status, source, created_at
       FROM orders WHERE ${where.join(' AND ')}
       ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    const total = Number(countRow?.total || 0);
    res.json({ orders: rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/export', requirePerm('orders:export'), async (_req, res, next) => {
  try {
    const rows = await query('SELECT order_number, customer_name, phone, area, subtotal, discount, delivery_fee, total, status, source, created_at FROM orders ORDER BY created_at DESC');
    const csv = toCsv(
      ['Order Number', 'Customer', 'Phone', 'Area', 'Subtotal', 'Discount', 'Delivery Fee', 'Total', 'Status', 'Source', 'Created At'],
      rows.map(r => [r.order_number, r.customer_name, r.phone, r.area, r.subtotal, r.discount, r.delivery_fee, r.total, r.status, r.source, r.created_at])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id', requirePerm('orders:read'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid order ID' });
    const order = await queryOne('SELECT * FROM orders WHERE id = ?', [id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    const items = await query('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [id]);
    const history = await query(
      `SELECT h.*, a.name AS admin_name
       FROM order_status_history h
       LEFT JOIN admins a ON a.id = h.admin_id
       WHERE h.order_id = ? ORDER BY h.created_at DESC`,
      [id]
    );
    res.json({ order, items, history });
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id/status', requirePerm('orders:update'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid order ID' });
    const parsed = parseBody(orderStatusSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const { status, cancel_reason, admin_note } = parsed.data;

    const before = await withTransaction(async tx => {
      const ord = await tx.queryOne('SELECT * FROM orders WHERE id = ? FOR UPDATE', [id]);
      if (!ord) throw Object.assign(new Error('Order not found'), { status: 404 });

      const fromStatus = ord.status;
      const items = await tx.execute('SELECT * FROM order_items WHERE order_id = ?', [id]);

      const wasStockDeducted = ['confirmed', 'packed', 'out_for_delivery', 'delivered'].includes(fromStatus);
      const willStockDeducted = ['confirmed', 'packed', 'out_for_delivery', 'delivered'].includes(status);

      // Reduce stock on confirmation; restore stock if cancelled/returned after confirmation
      if (!wasStockDeducted && willStockDeducted) {
        for (const it of items) {
          const p = await tx.queryOne('SELECT id, stock FROM products WHERE id = ? FOR UPDATE', [it.product_id]);
          if (p) {
            const nextStock = Math.max(0, Number(p.stock) - Number(it.quantity));
            await tx.execute('UPDATE products SET stock = ? WHERE id = ?', [nextStock, p.id]);
            await tx.execute(
              'INSERT INTO inventory_logs (product_id, change_qty, reason, note, admin_id) VALUES (?, ?, ?, ?, ?)',
              [p.id, -Number(it.quantity), 'order_confirmed', `Order ${ord.order_number}`, req.admin.id]
            );
          }
        }
      } else if (wasStockDeducted && ['cancelled', 'returned'].includes(status)) {
        for (const it of items) {
          const p = await tx.queryOne('SELECT id, stock FROM products WHERE id = ? FOR UPDATE', [it.product_id]);
          if (p) {
            const nextStock = Number(p.stock) + Number(it.quantity);
            await tx.execute('UPDATE products SET stock = ? WHERE id = ?', [nextStock, p.id]);
            await tx.execute(
              'INSERT INTO inventory_logs (product_id, change_qty, reason, note, admin_id) VALUES (?, ?, ?, ?, ?)',
              [p.id, Number(it.quantity), 'order_cancelled', `Order ${ord.order_number}`, req.admin.id]
            );
          }
        }
      }

      await tx.execute(
        'UPDATE orders SET status = ?, cancel_reason = ?, admin_note = COALESCE(?, admin_note) WHERE id = ?',
        [status, cancel_reason || ord.cancel_reason, admin_note !== undefined ? admin_note : null, id]
      );
      await tx.execute(
        'INSERT INTO order_status_history (order_id, from_status, to_status, note, admin_id) VALUES (?, ?, ?, ?, ?)',
        [id, fromStatus, status, cancel_reason || admin_note || null, req.admin.id]
      );
      return ord;
    });

    await writeAudit({ adminId: req.admin.id, action: 'order_status_updated', entity: 'order', entityId: id, before: { status: before.status }, after: { status, cancel_reason }, req });
    res.json({ ok: true });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

// 2. Customers
router.get('/customers', requirePerm('customers:read'), async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    const where = ['1=1'];
    const params = [];
    if (q) {
      where.push('(c.name LIKE ? OR c.phone LIKE ? OR c.address LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    const whereSql = where.join(' AND ');
    const countRow = await queryOne(`SELECT COUNT(*) AS total FROM customers c WHERE ${whereSql}`, params);
    const total = Number(countRow?.total || 0);

    const rows = await query(
      `SELECT c.id, c.name, c.phone, c.address, c.is_wholesale, c.notes, c.created_at,
              COUNT(o.id) AS order_count,
              COALESCE(SUM(CASE WHEN o.status NOT IN ('cancelled','returned') THEN o.total ELSE 0 END), 0) AS total_spent,
              MAX(o.created_at) AS last_order_at
       FROM customers c
       LEFT JOIN orders o ON o.customer_id = c.id
       WHERE ${whereSql}
       GROUP BY c.id
       ORDER BY total_spent DESC, c.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );
    res.json({ customers: rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    next(err);
  }
});

router.post('/customers/export', requirePerm('customers:export'), async (req, res, next) => {
  try {
    if (!(await verifyReauth(req.admin.id, req.body?.password))) {
      return res.status(401).json({ error: 'Password confirmation required to export customers.' });
    }
    const rows = await query(
      `SELECT c.name, c.phone, c.address, c.is_wholesale, COUNT(o.id) AS orders, COALESCE(SUM(o.total),0) AS spent
       FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id ORDER BY spent DESC`
    );
    await writeAudit({ adminId: req.admin.id, action: 'customers_exported', entity: 'customer', req });
    const csv = toCsv(['Name', 'Phone', 'Address', 'Wholesale', 'Orders', 'Total Spent'], rows.map(r => [r.name, r.phone, r.address, r.is_wholesale ? 'Yes' : 'No', r.orders, r.spent]));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.put('/customers/:id', requirePerm('customers:write'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = parseBody(z.object({ is_wholesale: z.boolean(), notes: z.string().max(1000).optional().default('') }).strict(), req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    await query('UPDATE customers SET is_wholesale = ?, notes = ? WHERE id = ?', [parsed.data.is_wholesale ? 1 : 0, parsed.data.notes, id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// 3. Coupons
router.get('/coupons', requirePerm('coupons:read'), async (_req, res, next) => {
  try {
    res.json({ coupons: await query('SELECT * FROM coupons ORDER BY id DESC') });
  } catch (err) { next(err); }
});

router.post('/coupons', requirePerm('coupons:write'), async (req, res, next) => {
  try {
    const parsed = parseBody(couponSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;
    const ins = await query(
      'INSERT INTO coupons (code, type, value, min_order, starts_at, ends_at, usage_limit, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [d.code.toUpperCase(), d.type, d.value, d.min_order, d.starts_at || null, d.ends_at || null, d.usage_limit ?? null, d.is_active ? 1 : 0]
    );
    await writeAudit({ adminId: req.admin.id, action: 'coupon_created', entity: 'coupon', entityId: ins.insertId, after: d, req });
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Coupon code already exists.' });
    next(err);
  }
});

router.put('/coupons/:id', requirePerm('coupons:write'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = parseBody(couponSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;
    await query(
      'UPDATE coupons SET code=?, type=?, value=?, min_order=?, starts_at=?, ends_at=?, usage_limit=?, is_active=? WHERE id=?',
      [d.code.toUpperCase(), d.type, d.value, d.min_order, d.starts_at || null, d.ends_at || null, d.usage_limit ?? null, d.is_active ? 1 : 0, id]
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// 4. Hero Banners & Site Settings
router.get('/banners', requirePerm('banners:read'), async (_req, res, next) => {
  try {
    res.json({ banners: await query('SELECT * FROM banners ORDER BY sort_order ASC, id ASC') });
  } catch (err) { next(err); }
});

router.post('/banners', requirePerm('banners:write'), async (req, res, next) => {
  try {
    const parsed = parseBody(bannerSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;
    const ins = await query(
      'INSERT INTO banners (title, subtitle, image, cta_text, cta_link, sort_order, tint, is_active, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [d.title, d.subtitle, d.image, d.cta_text, d.cta_link, d.sort_order, d.tint, d.is_active ? 1 : 0, d.starts_at || null, d.ends_at || null]
    );
    res.status(201).json({ id: ins.insertId });
  } catch (err) { next(err); }
});

router.put('/banners/:id', requirePerm('banners:write'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = parseBody(bannerSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;
    await query(
      'UPDATE banners SET title=?, subtitle=?, image=?, cta_text=?, cta_link=?, sort_order=?, tint=?, is_active=?, starts_at=?, ends_at=? WHERE id=?',
      [d.title, d.subtitle, d.image, d.cta_text, d.cta_link, d.sort_order, d.tint, d.is_active ? 1 : 0, d.starts_at || null, d.ends_at || null, id]
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.delete('/banners/:id', requirePerm('banners:write'), async (req, res, next) => {
  try {
    await query('DELETE FROM banners WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.get('/settings', requirePerm('settings:write'), async (_req, res, next) => {
  try {
    const rows = await query('SELECT setting_key, setting_value FROM site_settings');
    const settings = {};
    for (const r of rows) settings[r.setting_key] = r.setting_value;
    res.json({ settings });
  } catch (err) { next(err); }
});

router.put('/settings', requirePerm('settings:write'), async (req, res, next) => {
  try {
    const parsed = parseBody(updateSettingsSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    if (!(await verifyReauth(req.admin.id, parsed.data.password))) {
      return res.status(401).json({ error: 'Password confirmation failed.' });
    }
    await withTransaction(async tx => {
      for (const [k, v] of Object.entries(parsed.data.settings)) {
        await tx.execute(
          'INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = ?',
          [k, v, v]
        );
      }
    });
    await writeAudit({ adminId: req.admin.id, action: 'settings_updated', entity: 'site_settings', after: parsed.data.settings, req });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// 5. Reports
router.get('/reports', requirePerm('reports:read'), async (req, res, next) => {
  try {
    const from = typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from) ? req.query.from : '2000-01-01';
    const to = typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to) ? req.query.to : '2099-12-31';

    const byDay = await query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS period, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders WHERE DATE(created_at) BETWEEN ? AND ? AND status NOT IN ('cancelled','returned')
       GROUP BY period ORDER BY period DESC`,
      [from, to]
    );
    const byCategory = await query(
      `SELECT c.name AS category, SUM(oi.quantity) AS units, COALESCE(SUM(oi.price_snapshot * oi.quantity), 0) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       JOIN categories c ON c.id = p.category_id
       WHERE DATE(o.created_at) BETWEEN ? AND ? AND o.status NOT IN ('cancelled','returned')
       GROUP BY c.id, c.name ORDER BY revenue DESC`,
      [from, to]
    );
    const lowPerforming = await query(
      `SELECT p.id, p.name, p.stock, COALESCE(SUM(oi.quantity), 0) AS units_sold
       FROM products p
       LEFT JOIN order_items oi ON oi.product_id = p.id
       WHERE p.deleted_at IS NULL AND p.is_active = 1
       GROUP BY p.id, p.name, p.stock
       ORDER BY units_sold ASC, p.id ASC LIMIT 10`
    );
    res.json({ byDay, byCategory, lowPerforming });
  } catch (err) { next(err); }
});

// 6. Super Admin: Admins, Sessions, One-Time Reset Links & Audit Logs
router.get('/admins', requirePerm('admins:manage'), async (_req, res, next) => {
  try {
    const admins = await query(
      'SELECT id, name, email, role, totp_enabled, must_change_password, is_active, failed_attempts, locked_until, last_login_at, last_login_ip, created_at FROM admins ORDER BY id ASC'
    );
    const sessions = await query(
      `SELECT s.id, s.admin_id, a.name AS admin_name, a.email, s.device, s.ip, s.last_active_at, s.expires_at, s.revoked_at
       FROM admin_sessions s JOIN admins a ON a.id = s.admin_id
       WHERE s.revoked_at IS NULL AND s.expires_at > NOW()
       ORDER BY s.last_active_at DESC`
    );
    res.json({ admins, sessions });
  } catch (err) { next(err); }
});

router.post('/admins', requirePerm('admins:manage'), async (req, res, next) => {
  try {
    const parsed = parseBody(createAdminSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;
    const weakErr = validateStrongPassword(d.password);
    if (weakErr) return res.status(400).json({ error: weakErr });

    const hash = await hashPassword(d.password);
    const ins = await query(
      'INSERT INTO admins (name, email, password_hash, role, must_change_password, is_active) VALUES (?, ?, ?, ?, ?, 1)',
      [d.name, d.email.toLowerCase(), hash, d.role, d.must_change_password ? 1 : 0]
    );
    await writeAudit({ adminId: req.admin.id, action: 'admin_created', entity: 'admin', entityId: ins.insertId, after: { name: d.name, email: d.email, role: d.role }, req });
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Admin email already exists.' });
    next(err);
  }
});

router.put('/admins/:id', requirePerm('admins:manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = parseBody(updateAdminSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    if (!(await verifyReauth(req.admin.id, parsed.data.password))) {
      return res.status(401).json({ error: 'Password confirmation failed.' });
    }
    const before = await queryOne('SELECT id, role, is_active, must_change_password FROM admins WHERE id = ?', [id]);
    if (!before) return res.status(404).json({ error: 'Admin not found' });

    const d = parsed.data;
    await query(
      'UPDATE admins SET role = COALESCE(?, role), is_active = COALESCE(?, is_active), must_change_password = COALESCE(?, must_change_password) WHERE id = ?',
      [d.role ?? null, d.is_active !== undefined ? (d.is_active ? 1 : 0) : null, d.must_change_password !== undefined ? (d.must_change_password ? 1 : 0) : null, id]
    );
    if (d.is_active === false) {
      await query('UPDATE admin_sessions SET revoked_at = NOW() WHERE admin_id = ?', [id]);
    }
    await writeAudit({ adminId: req.admin.id, action: 'admin_updated', entity: 'admin', entityId: id, before, after: { role: d.role, is_active: d.is_active }, req });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/admins/:id/reset-link', requirePerm('admins:manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const raw = randomToken(32);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await query(
      'INSERT INTO admin_reset_tokens (admin_id, token_hash, created_by, expires_at) VALUES (?, ?, ?, ?)',
      [id, sha256(raw), req.admin.id, expiresAt]
    );
    await writeAudit({ adminId: req.admin.id, action: 'admin_reset_link_created', entity: 'admin', entityId: id, req });
    res.json({ resetToken: raw, expiresAt });
  } catch (err) { next(err); }
});

router.delete('/sessions/:id', requirePerm('admins:manage'), async (req, res, next) => {
  try {
    await query('UPDATE admin_sessions SET revoked_at = NOW() WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.get('/audit-logs', requirePerm('audit:read'), async (req, res, next) => {
  try {
    const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';
    const entity = typeof req.query.entity === 'string' ? req.query.entity.trim() : '';
    const where = ['1=1'];
    const params = [];
    if (action) { where.push('l.action = ?'); params.push(action); }
    if (entity) { where.push('l.entity = ?'); params.push(entity); }
    const logs = await query(
      `SELECT l.*, a.name AS admin_name, a.email AS admin_email
       FROM audit_logs l LEFT JOIN admins a ON a.id = l.admin_id
       WHERE ${where.join(' AND ')}
       ORDER BY l.created_at DESC LIMIT 200`,
      params
    );
    res.json({ logs });
  } catch (err) { next(err); }
});

export default router;
