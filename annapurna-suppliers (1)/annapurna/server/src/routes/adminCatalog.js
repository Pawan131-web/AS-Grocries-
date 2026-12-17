import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { query, queryOne, withTransaction } from '../db.js';
import { requireAdmin, requirePerm, csrfProtect, verifyReauth } from '../security/auth.js';
import { parseBody, sanitizeHtml } from '../security/validate.js';
import { writeAudit } from '../security/audit.js';
import { uploadMiddleware, processAndSaveImage, UPLOADS_DIR } from '../security/upload.js';

const router = express.Router();
router.use(requireAdmin);
router.use(csrfProtect);

const slugify = str => String(str).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const productSchema = z.object({
  sku: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(200),
  slug: z.string().trim().min(2).max(200).optional(),
  category_id: z.coerce.number().int().positive(),
  brand: z.string().trim().max(120).optional().default(''),
  description: z.string().max(5000).optional().default(''),
  price: z.coerce.number().min(0).max(1000000),
  old_price: z.coerce.number().min(0).max(1000000).nullable().optional(),
  stock: z.coerce.number().int().min(0).max(1000000).default(0),
  low_stock_threshold: z.coerce.number().int().min(0).max(10000).default(15),
  unit: z.string().trim().max(60).optional().default(''),
  shelf_life: z.string().trim().max(120).nullable().optional(),
  origin: z.string().trim().max(120).nullable().optional(),
  storage: z.string().trim().max(180).nullable().optional(),
  ingredients: z.string().max(2000).nullable().optional(),
  popularity: z.coerce.number().int().min(0).max(1000).default(50),
  is_active: z.boolean().default(true),
  is_featured: z.boolean().default(false),
  is_trending: z.boolean().default(false),
  images: z.array(z.object({ url: z.string().trim().min(1).max(500), alt: z.string().trim().max(200).optional().default('') }).strict()).max(10).optional(),
  variants: z.array(z.object({
    label: z.string().trim().min(1).max(100),
    sku: z.string().trim().min(2).max(80),
    price: z.coerce.number().min(0).max(1000000),
    old_price: z.coerce.number().min(0).max(1000000).nullable().optional(),
    stock: z.coerce.number().int().min(0).max(1000000).default(0)
  }).strict()).max(20).optional()
}).strict();

const categorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(120).optional(),
  image: z.string().trim().max(500).optional().default(''),
  sort_order: z.coerce.number().int().min(0).max(1000).default(0),
  is_active: z.boolean().default(true)
}).strict();

const adjustStockSchema = z.object({
  product_id: z.coerce.number().int().positive(),
  change_qty: z.coerce.number().int().min(-100000).max(100000).refine(v => v !== 0, 'Quantity change cannot be 0'),
  reason: z.enum(['received', 'damaged', 'correction']),
  note: z.string().trim().max(255).optional().default('')
}).strict();

const bulkProductSchema = z.object({
  action: z.enum(['activate', 'deactivate', 'delete', 'change_category']),
  ids: z.array(z.coerce.number().int().positive()).min(1).max(200),
  category_id: z.coerce.number().int().positive().optional(),
  password: z.string().optional()
}).strict();

const bulkPriceStockSchema = z.object({
  updates: z.array(z.object({
    id: z.coerce.number().int().positive(),
    price: z.coerce.number().min(0).max(1000000),
    stock: z.coerce.number().int().min(0).max(1000000)
  }).strict()).min(1).max(100)
}).strict();

// 1. Dashboard Overview
router.get('/dashboard', requirePerm('dashboard:read'), async (req, res, next) => {
  try {
    const allowedDays = new Set([7, 14, 30, 90]);
    const days = allowedDays.has(Number(req.query.days)) ? Number(req.query.days) : 14;

    const kpiToday = await queryOne(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders WHERE DATE(created_at) = CURDATE() AND status NOT IN ('cancelled','returned')`
    );
    const kpi7d = await queryOne(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) AND status NOT IN ('cancelled','returned')`
    );
    const kpi30d = await queryOne(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue, COALESCE(AVG(total), 0) AS aov
       FROM orders WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) AND status NOT IN ('cancelled','returned')`
    );
    const kpiAll = await queryOne(
      `SELECT COUNT(*) AS totalOrders,
              COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','returned') THEN total ELSE 0 END), 0) AS totalRevenue,
              SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS pendingOrders
       FROM orders`
    );
    const kpiPeriod = await queryOne(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY) AND status NOT IN ('cancelled','returned')`,
      [days]
    );
    const kpiPrevPeriod = await queryOne(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
         AND created_at < DATE_SUB(NOW(), INTERVAL ? DAY)
         AND status NOT IN ('cancelled','returned')`,
      [days * 2, days]
    );
    const catalogCounts = await queryOne(
      `SELECT COUNT(*) AS totalProducts,
              SUM(CASE WHEN stock > 0 AND stock <= low_stock_threshold THEN 1 ELSE 0 END) AS lowStockCount,
              SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END) AS outOfStockCount
       FROM products WHERE deleted_at IS NULL`
    );
    const custCountRow = await queryOne('SELECT COUNT(*) AS totalCustomers FROM customers');

    const statusCounts = await query('SELECT status, COUNT(*) AS cnt FROM orders GROUP BY status');
    const dailySales = await query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND status NOT IN ('cancelled','returned')
       GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
       ORDER BY day ASC`,
      [days]
    );
    const salesByCategory = await query(
      `SELECT c.name AS category, SUM(oi.quantity) AS units, SUM(oi.price_snapshot * oi.quantity) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       JOIN categories c ON c.id = p.category_id
       WHERE o.status NOT IN ('cancelled','returned')
       GROUP BY c.id, c.name
       ORDER BY revenue DESC LIMIT 6`
    );
    const topProducts = await query(
      `SELECT oi.product_id, oi.name_snapshot AS name, SUM(oi.quantity) AS units, SUM(oi.price_snapshot * oi.quantity) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status NOT IN ('cancelled','returned')
       GROUP BY oi.product_id, oi.name_snapshot
       ORDER BY units DESC LIMIT 5`
    );
    const lowStock = await query(
      `SELECT id, name, sku, stock, low_stock_threshold
       FROM products WHERE deleted_at IS NULL AND is_active = 1 AND stock <= low_stock_threshold
       ORDER BY stock ASC LIMIT 12`
    );
    const recentOrders = await query(
      `SELECT id, order_number, customer_name, total, status, source, created_at
       FROM orders ORDER BY created_at DESC LIMIT 10`
    );
    const custStats = await queryOne(
      `SELECT
         SUM(CASE WHEN cnt = 1 THEN 1 ELSE 0 END) AS new_customers,
         SUM(CASE WHEN cnt > 1 THEN 1 ELSE 0 END) AS repeat_customers
       FROM (SELECT customer_id, COUNT(*) AS cnt FROM orders WHERE customer_id IS NOT NULL GROUP BY customer_id) t`
    );

    res.json({
      days,
      kpiToday,
      kpi7d,
      kpi30d,
      kpiAll: {
        totalOrders: Number(kpiAll?.totalOrders || 0),
        totalRevenue: Number(kpiAll?.totalRevenue || 0),
        pendingOrders: Number(kpiAll?.pendingOrders || 0),
        totalProducts: Number(catalogCounts?.totalProducts || 0),
        lowStockCount: Number(catalogCounts?.lowStockCount || 0),
        outOfStockCount: Number(catalogCounts?.outOfStockCount || 0),
        totalCustomers: Number(custCountRow?.totalCustomers || 0)
      },
      kpiPeriod: {
        orders: Number(kpiPeriod?.orders || 0),
        revenue: Number(kpiPeriod?.revenue || 0),
        prevOrders: Number(kpiPrevPeriod?.orders || 0),
        prevRevenue: Number(kpiPrevPeriod?.revenue || 0)
      },
      statusCounts,
      dailySales,
      salesByCategory,
      topProducts,
      lowStock,
      recentOrders,
      customerSplit: {
        newCustomers: Number(custStats?.new_customers || 0),
        repeatCustomers: Number(custStats?.repeat_customers || 0)
      }
    });
  } catch (err) {
    next(err);
  }
});

const PRODUCT_SORT_WHITELIST = {
  newest: 'p.id DESC',
  oldest: 'p.id ASC',
  name_asc: 'p.name ASC',
  name_desc: 'p.name DESC',
  price_asc: 'p.price ASC, p.id DESC',
  price_desc: 'p.price DESC, p.id DESC',
  stock_asc: 'p.stock ASC, p.id DESC',
  stock_desc: 'p.stock DESC, p.id DESC',
  updated_desc: 'p.updated_at DESC, p.id DESC'
};

// 2. Products CRUD, Bulk, Duplicate, Restore, CSV
router.get('/products', requirePerm('products:read'), async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const catId = req.query.category_id ? Number(req.query.category_id) : 0;
    const brand = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const featured = req.query.featured === '1';
    const trending = req.query.trending === '1';
    const stockFilter = req.query.stock || '';
    const minPrice = req.query.min_price !== undefined && req.query.min_price !== '' ? Number(req.query.min_price) : null;
    const maxPrice = req.query.max_price !== undefined && req.query.max_price !== '' ? Number(req.query.max_price) : null;
    const showDeleted = req.query.deleted === '1';
    const sortKey = typeof req.query.sort === 'string' && PRODUCT_SORT_WHITELIST[req.query.sort] ? req.query.sort : 'newest';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const where = [showDeleted ? 'p.deleted_at IS NOT NULL' : 'p.deleted_at IS NULL'];
    const params = [];
    if (q) {
      where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.brand LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (catId > 0) {
      where.push('p.category_id = ?');
      params.push(catId);
    }
    if (brand) {
      where.push('p.brand = ?');
      params.push(brand);
    }
    if (status === 'active') where.push('p.is_active = 1');
    if (status === 'inactive') where.push('p.is_active = 0');
    if (featured) where.push('p.is_featured = 1');
    if (trending) where.push('p.is_trending = 1');
    if (stockFilter === 'in') where.push('p.stock > p.low_stock_threshold');
    if (stockFilter === 'low') where.push('p.stock > 0 AND p.stock <= p.low_stock_threshold');
    if (stockFilter === 'out') where.push('p.stock <= 0');
    if (minPrice !== null && Number.isFinite(minPrice)) {
      where.push('p.price >= ?');
      params.push(minPrice);
    }
    if (maxPrice !== null && Number.isFinite(maxPrice)) {
      where.push('p.price <= ?');
      params.push(maxPrice);
    }

    const whereSql = where.join(' AND ');
    const countRow = await queryOne(`SELECT COUNT(*) AS total FROM products p WHERE ${whereSql}`, params);
    const total = Number(countRow?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const orderBy = PRODUCT_SORT_WHITELIST[sortKey];
    const rows = await query(
      `SELECT p.*, c.name AS category_name,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS image
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    const brandRows = await query(
      `SELECT DISTINCT brand FROM products WHERE deleted_at IS NULL AND brand <> '' ORDER BY brand ASC`
    );

    res.json({
      products: rows,
      total,
      page,
      limit,
      totalPages,
      brands: brandRows.map(r => r.brand)
    });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:id', requirePerm('products:read'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid product ID' });
    const product = await queryOne('SELECT * FROM products WHERE id = ?', [id]);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    const images = await query('SELECT id, url, alt, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC', [id]);
    const variants = await query('SELECT * FROM product_variants WHERE product_id = ? ORDER BY id ASC', [id]);
    res.json({ product, images, variants });
  } catch (err) {
    next(err);
  }
});

router.post('/products', requirePerm('products:write'), async (req, res, next) => {
  try {
    const parsed = parseBody(productSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;
    const slug = d.slug ? slugify(d.slug) : `${slugify(d.name)}-${Date.now().toString(36)}`;
    const cleanDesc = sanitizeHtml(d.description);

    const newId = await withTransaction(async tx => {
      const resIns = await tx.execute(
        `INSERT INTO products
         (sku, name, slug, category_id, brand, description, price, old_price, stock, low_stock_threshold, unit, shelf_life, origin, storage, ingredients, popularity, is_active, is_featured, is_trending, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          d.sku, d.name, slug, d.category_id, d.brand, cleanDesc || null, d.price, d.old_price ?? null,
          d.stock, d.low_stock_threshold, d.unit, d.shelf_life || null, d.origin || null,
          d.storage || null, d.ingredients || null, d.popularity, d.is_active ? 1 : 0,
          d.is_featured ? 1 : 0, d.is_trending ? 1 : 0, req.admin.id
        ]
      );
      const pid = resIns.insertId;
      if (d.images?.length) {
        for (let i = 0; i < d.images.length; i++) {
          await tx.execute('INSERT INTO product_images (product_id, url, alt, sort_order) VALUES (?, ?, ?, ?)', [pid, d.images[i].url, d.images[i].alt || d.name, i]);
        }
      }
      if (d.variants?.length) {
        for (const v of d.variants) {
          await tx.execute(
            'INSERT INTO product_variants (product_id, label, sku, price, old_price, stock) VALUES (?, ?, ?, ?, ?, ?)',
            [pid, v.label, v.sku, v.price, v.old_price ?? null, v.stock]
          );
        }
      }
      return pid;
    });

    await writeAudit({ adminId: req.admin.id, action: 'product_created', entity: 'product', entityId: newId, after: d, req });
    res.status(201).json({ id: newId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'SKU or slug already exists.' });
    next(err);
  }
});

router.put('/products/:id', requirePerm('products:write'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid product ID' });
    const parsed = parseBody(productSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const before = await queryOne('SELECT * FROM products WHERE id = ?', [id]);
    if (!before) return res.status(404).json({ error: 'Product not found' });

    const d = parsed.data;
    const slug = d.slug ? slugify(d.slug) : before.slug;
    const cleanDesc = sanitizeHtml(d.description);

    await withTransaction(async tx => {
      await tx.execute(
        `UPDATE products SET
          sku=?, name=?, slug=?, category_id=?, brand=?, description=?, price=?, old_price=?,
          stock=?, low_stock_threshold=?, unit=?, shelf_life=?, origin=?, storage=?, ingredients=?,
          popularity=?, is_active=?, is_featured=?, is_trending=?
         WHERE id=?`,
        [
          d.sku, d.name, slug, d.category_id, d.brand, cleanDesc || null, d.price, d.old_price ?? null,
          d.stock, d.low_stock_threshold, d.unit, d.shelf_life || null, d.origin || null,
          d.storage || null, d.ingredients || null, d.popularity, d.is_active ? 1 : 0,
          d.is_featured ? 1 : 0, d.is_trending ? 1 : 0, id
        ]
      );
      if (d.images) {
        await tx.execute('DELETE FROM product_images WHERE product_id = ?', [id]);
        for (let i = 0; i < d.images.length; i++) {
          await tx.execute('INSERT INTO product_images (product_id, url, alt, sort_order) VALUES (?, ?, ?, ?)', [id, d.images[i].url, d.images[i].alt || d.name, i]);
        }
      }
      if (d.variants) {
        await tx.execute('DELETE FROM product_variants WHERE product_id = ?', [id]);
        for (const v of d.variants) {
          await tx.execute(
            'INSERT INTO product_variants (product_id, label, sku, price, old_price, stock) VALUES (?, ?, ?, ?, ?, ?)',
            [id, v.label, v.sku, v.price, v.old_price ?? null, v.stock]
          );
        }
      }
    });

    await writeAudit({ adminId: req.admin.id, action: 'product_updated', entity: 'product', entityId: id, before, after: d, req });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'SKU or slug already exists.' });
    next(err);
  }
});

router.delete('/products/:id', requirePerm('products:delete'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid product ID' });
    const reauthOk = await verifyReauth(req.admin.id, req.body?.password);
    if (!reauthOk) return res.status(401).json({ error: 'Password confirmation failed.' });

    const before = await queryOne('SELECT id, name, deleted_at FROM products WHERE id = ?', [id]);
    if (!before) return res.status(404).json({ error: 'Product not found' });

    await query('UPDATE products SET deleted_at = NOW(), is_active = 0 WHERE id = ?', [id]);
    await writeAudit({ adminId: req.admin.id, action: 'product_soft_deleted', entity: 'product', entityId: id, before, req });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/restore', requirePerm('products:write'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await query('UPDATE products SET deleted_at = NULL WHERE id = ?', [id]);
    await writeAudit({ adminId: req.admin.id, action: 'product_restored', entity: 'product', entityId: id, req });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/duplicate', requirePerm('products:write'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const orig = await queryOne('SELECT * FROM products WHERE id = ?', [id]);
    if (!orig) return res.status(404).json({ error: 'Product not found' });
    const suffix = Date.now().toString(36).slice(-4).toUpperCase();
    const resIns = await query(
      `INSERT INTO products
       (sku, name, slug, category_id, brand, description, price, old_price, stock, low_stock_threshold, unit, popularity, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [`${orig.sku}-${suffix}`, `${orig.name} (Copy)`, `${orig.slug}-${suffix.toLowerCase()}`, orig.category_id, orig.brand, orig.description, orig.price, orig.old_price, orig.stock, orig.low_stock_threshold, orig.unit, orig.popularity, req.admin.id]
    );
    const imgs = await query('SELECT url, alt, sort_order FROM product_images WHERE product_id = ?', [id]);
    for (const im of imgs) {
      await query('INSERT INTO product_images (product_id, url, alt, sort_order) VALUES (?, ?, ?, ?)', [resIns.insertId, im.url, im.alt, im.sort_order]);
    }
    res.status(201).json({ id: resIns.insertId });
  } catch (err) {
    next(err);
  }
});

router.post('/products/bulk', requirePerm('products:write'), async (req, res, next) => {
  try {
    const parsed = parseBody(bulkProductSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const { action, ids, category_id, password } = parsed.data;
    const placeholders = ids.map(() => '?').join(',');

    if (action === 'delete') {
      if (!(await verifyReauth(req.admin.id, password))) {
        return res.status(401).json({ error: 'Password confirmation required to delete products.' });
      }
      await query(`UPDATE products SET deleted_at = NOW(), is_active = 0 WHERE id IN (${placeholders})`, ids);
    } else if (action === 'activate') {
      await query(`UPDATE products SET is_active = 1 WHERE id IN (${placeholders})`, ids);
    } else if (action === 'deactivate') {
      await query(`UPDATE products SET is_active = 0 WHERE id IN (${placeholders})`, ids);
    } else if (action === 'change_category' && category_id) {
      await query(`UPDATE products SET category_id = ? WHERE id IN (${placeholders})`, [category_id, ...ids]);
    }

    await writeAudit({ adminId: req.admin.id, action: `products_bulk_${action}`, entity: 'product', after: { ids, category_id }, req });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/products/bulk-price-stock', requirePerm('products:write'), async (req, res, next) => {
  try {
    const parsed = parseBody(bulkPriceStockSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    await withTransaction(async tx => {
      for (const u of parsed.data.updates) {
        await tx.execute('UPDATE products SET price = ?, stock = ? WHERE id = ?', [u.price, u.stock, u.id]);
      }
    });
    await writeAudit({ adminId: req.admin.id, action: 'products_bulk_price_stock', entity: 'product', after: parsed.data.updates, req });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// 3. Categories
router.get('/categories', requirePerm('categories:read'), async (_req, res, next) => {
  try {
    const rows = await query(
      `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.deleted_at IS NULL) AS product_count
       FROM categories c ORDER BY c.sort_order ASC, c.id ASC`
    );
    res.json({ categories: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', requirePerm('categories:write'), async (req, res, next) => {
  try {
    const parsed = parseBody(categorySchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;
    const slug = d.slug ? slugify(d.slug) : slugify(d.name);
    const resIns = await query(
      'INSERT INTO categories (name, slug, image, sort_order, is_active) VALUES (?, ?, ?, ?, ?)',
      [d.name, slug, d.image, d.sort_order, d.is_active ? 1 : 0]
    );
    await writeAudit({ adminId: req.admin.id, action: 'category_created', entity: 'category', entityId: resIns.insertId, after: d, req });
    res.status(201).json({ id: resIns.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Category slug already exists.' });
    next(err);
  }
});

router.put('/categories/:id', requirePerm('categories:write'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = parseBody(categorySchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;
    await query(
      'UPDATE categories SET name=?, slug=?, image=?, sort_order=?, is_active=? WHERE id=?',
      [d.name, d.slug ? slugify(d.slug) : slugify(d.name), d.image, d.sort_order, d.is_active ? 1 : 0, id]
    );
    await writeAudit({ adminId: req.admin.id, action: 'category_updated', entity: 'category', entityId: id, after: d, req });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/categories/reorder', requirePerm('categories:write'), async (req, res, next) => {
  try {
    const ids = z.array(z.coerce.number().int().positive()).safeParse(req.body?.ids);
    if (!ids.success) return res.status(400).json({ error: 'Invalid category order list' });
    await withTransaction(async tx => {
      for (let i = 0; i < ids.data.length; i++) {
        await tx.execute('UPDATE categories SET sort_order = ? WHERE id = ?', [i + 1, ids.data[i]]);
      }
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', requirePerm('categories:delete'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const cnt = await queryOne('SELECT COUNT(*) AS cnt FROM products WHERE category_id = ? AND deleted_at IS NULL', [id]);
    if (cnt && cnt.cnt > 0) {
      return res.status(409).json({ error: `Cannot delete category with ${cnt.cnt} active products. Move them first.` });
    }
    await query('DELETE FROM categories WHERE id = ?', [id]);
    await writeAudit({ adminId: req.admin.id, action: 'category_deleted', entity: 'category', entityId: id, req });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// 4. Inventory Adjustments & Logs
router.get('/inventory', requirePerm('inventory:read'), async (_req, res, next) => {
  try {
    const summary = await queryOne(
      `SELECT COUNT(*) AS totalProducts,
              SUM(CASE WHEN stock > low_stock_threshold THEN 1 ELSE 0 END) AS inStockCount,
              SUM(CASE WHEN stock > 0 AND stock <= low_stock_threshold THEN 1 ELSE 0 END) AS lowStockCount,
              SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END) AS outOfStockCount,
              COALESCE(SUM(stock), 0) AS totalUnits
       FROM products WHERE deleted_at IS NULL`
    );
    const lowStock = await query(
      'SELECT id, sku, name, stock, low_stock_threshold, unit FROM products WHERE deleted_at IS NULL AND stock <= low_stock_threshold ORDER BY stock ASC'
    );
    const logs = await query(
      `SELECT l.*, p.name AS product_name, p.sku AS product_sku, p.stock AS current_stock, a.name AS admin_name
       FROM inventory_logs l
       JOIN products p ON p.id = l.product_id
       LEFT JOIN admins a ON a.id = l.admin_id
       ORDER BY l.created_at DESC LIMIT 100`
    );
    res.json({ summary, lowStock, logs });
  } catch (err) {
    next(err);
  }
});

router.post('/inventory/adjust', requirePerm('inventory:adjust'), async (req, res, next) => {
  try {
    const parsed = parseBody(adjustStockSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const { product_id, change_qty, reason, note } = parsed.data;

    const nextStock = await withTransaction(async tx => {
      const p = await tx.queryOne('SELECT id, stock FROM products WHERE id = ? FOR UPDATE', [product_id]);
      if (!p) throw Object.assign(new Error('Product not found'), { status: 404 });
      const updated = Math.max(0, Number(p.stock) + change_qty);
      await tx.execute('UPDATE products SET stock = ? WHERE id = ?', [updated, product_id]);
      await tx.execute(
        'INSERT INTO inventory_logs (product_id, change_qty, reason, note, admin_id) VALUES (?, ?, ?, ?, ?)',
        [product_id, change_qty, reason, note || null, req.admin.id]
      );
      return updated;
    });

    await writeAudit({ adminId: req.admin.id, action: 'inventory_adjusted', entity: 'product', entityId: product_id, after: { change_qty, reason, nextStock }, req });
    res.json({ ok: true, stock: nextStock });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

// 5. Media Library
router.get('/media', requirePerm('media:read'), async (_req, res, next) => {
  try {
    const files = await query('SELECT * FROM media_files ORDER BY created_at DESC');
    const catalogImages = await query(
      `SELECT pi.url, MIN(pi.alt) AS alt, COUNT(DISTINCT pi.product_id) AS usage_count
       FROM product_images pi
       JOIN products p ON p.id = pi.product_id AND p.deleted_at IS NULL
       GROUP BY pi.url
       ORDER BY MAX(pi.id) DESC`
    );
    res.json({ files, catalogImages });
  } catch (err) {
    next(err);
  }
});

router.post('/media/upload', requirePerm('media:write'), uploadMiddleware.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file provided.' });
    const saved = await processAndSaveImage(req.file.buffer);
    const ins = await query(
      'INSERT INTO media_files (filename, url, mime_type, size_bytes, uploaded_by) VALUES (?, ?, ?, ?, ?)',
      [saved.filename, saved.url, saved.mimeType, saved.sizeBytes, req.admin.id]
    );
    await writeAudit({ adminId: req.admin.id, action: 'media_uploaded', entity: 'media', entityId: ins.insertId, after: saved, req });
    res.status(201).json({ id: ins.insertId, ...saved });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.delete('/media/:id', requirePerm('media:delete'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const media = await queryOne('SELECT * FROM media_files WHERE id = ?', [id]);
    if (!media) return res.status(404).json({ error: 'Media file not found' });

    const inProd = await queryOne('SELECT id FROM product_images WHERE url = ? LIMIT 1', [media.url]);
    const inCat = await queryOne('SELECT id FROM categories WHERE image = ? LIMIT 1', [media.url]);
    const inBan = await queryOne('SELECT id FROM banners WHERE image = ? LIMIT 1', [media.url]);
    if (inProd || inCat || inBan) {
      return res.status(409).json({ error: 'Cannot delete image while it is in use by a product, category, or banner.' });
    }

    await query('DELETE FROM media_files WHERE id = ?', [id]);
    await fs.unlink(path.join(UPLOADS_DIR, media.filename)).catch(() => {});
    await writeAudit({ adminId: req.admin.id, action: 'media_deleted', entity: 'media', entityId: id, before: media, req });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
