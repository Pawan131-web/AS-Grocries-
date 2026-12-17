import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, queryOne, withTransaction } from '../db.js';
import { broadcastAdminEvent } from '../events.js';

const router = express.Router();

const publicOrderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many order requests. Please wait a few minutes or message us on WhatsApp.' }
});

const SORT_WHITELIST = {
  popular: 'p.popularity DESC, p.id ASC',
  newest: 'p.created_at DESC, p.id DESC',
  'price-asc': 'p.price ASC, p.id ASC',
  'price-desc': 'p.price DESC, p.id ASC'
};

const orderItemSchema = z.object({
  productId: z.coerce.number().int().positive(),
  variantId: z.coerce.number().int().positive().nullable().optional(),
  quantity: z.coerce.number().int().min(1).max(500)
}).strict();

const createOrderSchema = z.object({
  customer_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  address: z.string().trim().max(250).optional().default(''),
  area: z.string().trim().max(120).optional().default('Kathmandu Valley'),
  note: z.string().trim().max(500).optional().default(''),
  coupon_code: z.string().trim().max(60).optional().default(''),
  source: z.enum(['whatsapp', 'wholesale']).optional().default('whatsapp'),
  items: z.array(orderItemSchema).min(1).max(100)
}).strict();

const validateCouponSchema = z.object({
  code: z.string().trim().min(1).max(60),
  items: z.array(orderItemSchema).min(1).max(100)
}).strict();

async function getSettingsMap(executor = { query }) {
  const rows = await executor.query('SELECT setting_key, setting_value FROM site_settings');
  const map = {};
  for (const r of rows) map[r.setting_key] = r.setting_value;
  return map;
}

function computeCouponDiscount(coupon, subtotal) {
  if (!coupon || !coupon.is_active) return { valid: false, reason: 'Invalid or inactive coupon.' };
  const now = new Date();
  if (coupon.starts_at && new Date(coupon.starts_at) > now) return { valid: false, reason: 'Coupon is not active yet.' };
  if (coupon.ends_at && new Date(coupon.ends_at) < now) return { valid: false, reason: 'Coupon has expired.' };
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return { valid: false, reason: 'Coupon usage limit reached.' };
  }
  if (subtotal < Number(coupon.min_order || 0)) {
    return { valid: false, reason: `Minimum order of Rs. ${coupon.min_order} required.` };
  }
  const discount = coupon.type === 'percent'
    ? Math.min(subtotal, Math.round((subtotal * Number(coupon.value)) / 100))
    : Math.min(subtotal, Number(coupon.value));
  return { valid: true, discount };
}

router.get('/health', async (_req, res, next) => {
  try {
    await query('SELECT 1');
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/categories', async (_req, res, next) => {
  try {
    const rows = await query(
      'SELECT id, name, slug, image, sort_order FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    );
    res.json({ categories: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/products', async (req, res, next) => {
  try {
    const cat = typeof req.query.cat === 'string' ? req.query.cat.trim().slice(0, 100) : '';
    const brand = typeof req.query.brand === 'string' ? req.query.brand.trim().slice(0, 100) : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const max = req.query.max ? Math.min(100000, Math.max(0, Number(req.query.max) || 0)) : 0;
    const inStock = req.query.inStock === '1' || req.query.inStock === 'true';
    const sortKey = typeof req.query.sort === 'string' && SORT_WHITELIST[req.query.sort] ? req.query.sort : 'popular';

    const where = ['p.is_active = 1', 'p.deleted_at IS NULL', 'c.is_active = 1'];
    const params = [];

    if (cat && cat !== 'new') {
      where.push('c.slug = ?');
      params.push(cat);
    }
    if (brand) {
      where.push('p.brand = ?');
      params.push(brand);
    }
    if (q) {
      where.push('(p.name LIKE ? OR p.brand LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (max > 0) {
      where.push('p.price <= ?');
      params.push(max);
    }
    if (inStock) {
      where.push('p.stock > 0');
    }

    const orderBy = SORT_WHITELIST[sortKey];
    const products = await query(
      `SELECT p.id, p.sku, p.name, p.slug, c.slug AS cat, c.name AS category_name,
              p.brand, p.description, p.price, p.old_price, p.stock, p.unit,
              p.shelf_life, p.origin, p.storage, p.ingredients,
              p.popularity, p.is_featured, p.is_trending, p.created_at
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}`,
      params
    );

    if (!products.length) return res.json({ products: [] });

    const ids = products.map(p => p.id);
    const placeholders = ids.map(() => '?').join(',');
    const images = await query(
      `SELECT product_id, url, alt, sort_order FROM product_images WHERE product_id IN (${placeholders}) ORDER BY sort_order ASC, id ASC`,
      ids
    );
    const variants = await query(
      `SELECT id, product_id, label, sku, price, old_price, stock FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY id ASC`,
      ids
    );

    const imgMap = new Map();
    for (const im of images) {
      if (!imgMap.has(im.product_id)) imgMap.set(im.product_id, []);
      imgMap.get(im.product_id).push(im.url);
    }
    const varMap = new Map();
    for (const v of variants) {
      if (!varMap.has(v.product_id)) varMap.set(v.product_id, []);
      varMap.get(v.product_id).push(v);
    }

    const enriched = products.map(p => {
      const imgs = imgMap.get(p.id) || [];
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        cat: p.cat,
        category_name: p.category_name,
        brand: p.brand,
        desc: p.description || undefined,
        price: Number(p.price),
        old: p.old_price ? Number(p.old_price) : 0,
        stock: Number(p.stock),
        weight: p.unit || '',
        shelfLife: p.shelf_life || undefined,
        origin: p.origin || undefined,
        storage: p.storage || undefined,
        ingredients: p.ingredients || undefined,
        pop: p.popularity,
        isNew: p.is_featured ? 1 : 0,
        img: imgs[0] || '/Image/image.png',
        images: imgs,
        variants: varMap.get(p.id) || []
      };
    });

    res.json({ products: enriched });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:idOrSlug', async (req, res, next) => {
  try {
    const raw = String(req.params.idOrSlug || '').trim().slice(0, 200);
    const isNum = /^\d+$/.test(raw);
    const p = await queryOne(
      `SELECT p.*, c.slug AS cat, c.name AS category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${isNum ? 'p.id = ?' : 'p.slug = ?'} AND p.is_active = 1 AND p.deleted_at IS NULL`,
      [isNum ? Number(raw) : raw]
    );
    if (!p) return res.status(404).json({ error: 'Product not found' });

    const images = await query(
      'SELECT url, alt, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC',
      [p.id]
    );
    const variants = await query(
      'SELECT id, label, sku, price, old_price, stock FROM product_variants WHERE product_id = ? ORDER BY id ASC',
      [p.id]
    );

    res.json({
      product: {
        id: p.id,
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        cat: p.cat,
        category_name: p.category_name,
        brand: p.brand,
        desc: p.description || undefined,
        price: Number(p.price),
        old: p.old_price ? Number(p.old_price) : 0,
        stock: Number(p.stock),
        weight: p.unit || '',
        shelfLife: p.shelf_life || undefined,
        origin: p.origin || undefined,
        storage: p.storage || undefined,
        ingredients: p.ingredients || undefined,
        pop: p.popularity,
        img: images[0]?.url || '/Image/image.png',
        images: images.map(i => i.url),
        variants
      }
    });
  } catch (err) {
    next(err);
  }
});

router.get('/banners', async (_req, res, next) => {
  try {
    const rows = await query(
      `SELECT id, title, subtitle, image, cta_text, cta_link, sort_order, tint
       FROM banners
       WHERE is_active = 1
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY sort_order ASC, id ASC`
    );
    res.json({ banners: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/settings', async (_req, res, next) => {
  try {
    const map = await getSettingsMap();
    res.json({ settings: map });
  } catch (err) {
    next(err);
  }
});

router.post('/coupons/validate', async (req, res, next) => {
  try {
    const parsed = validateCouponSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid coupon request' });

    const { code, items } = parsed.data;
    let subtotal = 0;
    for (const it of items) {
      const p = await queryOne('SELECT id, price, stock FROM products WHERE id = ? AND is_active = 1 AND deleted_at IS NULL', [it.productId]);
      if (!p) return res.status(400).json({ error: 'One or more products are unavailable.' });
      let unitPrice = Number(p.price);
      if (it.variantId) {
        const v = await queryOne('SELECT price FROM product_variants WHERE id = ? AND product_id = ?', [it.variantId, p.id]);
        if (!v) return res.status(400).json({ error: 'Invalid product variant.' });
        unitPrice = Number(v.price);
      }
      subtotal += unitPrice * it.quantity;
    }

    const coupon = await queryOne('SELECT * FROM coupons WHERE code = ?', [code.toUpperCase()]);
    const check = computeCouponDiscount(coupon, subtotal);
    if (!check.valid) return res.status(400).json({ error: check.reason });

    res.json({ valid: true, code: coupon.code, discount: check.discount, subtotal });
  } catch (err) {
    next(err);
  }
});

router.post('/orders', publicOrderLimiter, async (req, res, next) => {
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please check your order details and try again.' });
    }

    const data = parsed.data;
    const result = await withTransaction(async tx => {
      const settings = await getSettingsMap({
        query: (sql, params) => tx.execute(sql, params)
      });

      let subtotal = 0;
      const lineSnapshots = [];

      for (const reqItem of data.items) {
        const p = await tx.queryOne(
          'SELECT id, name, price, stock, unit FROM products WHERE id = ? AND is_active = 1 AND deleted_at IS NULL',
          [reqItem.productId]
        );
        if (!p) {
          const err = new Error('One or more items in your cart are no longer available.');
          err.status = 400;
          throw err;
        }

        let unitPrice = Number(p.price);
        let availableStock = Number(p.stock);
        let snapshotName = p.name;

        if (reqItem.variantId) {
          const v = await tx.queryOne(
            'SELECT id, label, price, stock FROM product_variants WHERE id = ? AND product_id = ?',
            [reqItem.variantId, p.id]
          );
          if (!v) {
            const err = new Error('Selected variant is invalid.');
            err.status = 400;
            throw err;
          }
          unitPrice = Number(v.price);
          availableStock = Number(v.stock);
          snapshotName = `${p.name} (${v.label})`;
        }

        if (availableStock < reqItem.quantity) {
          const err = new Error(`Only ${availableStock} left in stock for ${snapshotName}.`);
          err.status = 400;
          throw err;
        }

        subtotal += unitPrice * reqItem.quantity;
        lineSnapshots.push({
          productId: p.id,
          variantId: reqItem.variantId || null,
          nameSnapshot: snapshotName,
          priceSnapshot: unitPrice,
          quantity: reqItem.quantity
        });
      }

      let discount = 0;
      let appliedCoupon = null;
      if (data.coupon_code) {
        const coupon = await tx.queryOne('SELECT * FROM coupons WHERE code = ? FOR UPDATE', [data.coupon_code.toUpperCase()]);
        const check = computeCouponDiscount(coupon, subtotal);
        if (!check.valid) {
          const err = new Error(check.reason);
          err.status = 400;
          throw err;
        }
        discount = check.discount;
        appliedCoupon = coupon.code;
        await tx.execute('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [coupon.id]);
      }

      const threshold = Number(settings.free_delivery_threshold || 2000);
      let deliveryFee = 0;
      if (subtotal - discount < threshold && settings.delivery_areas) {
        try {
          const areas = JSON.parse(settings.delivery_areas);
          const matched = areas.find(a => a.area.toLowerCase() === data.area.toLowerCase());
          if (matched) deliveryFee = Number(matched.fee || 0);
        } catch {
          deliveryFee = 0;
        }
      }

      const total = Math.max(0, subtotal - discount + deliveryFee);

      // Upsert customer by phone
      let customer = await tx.queryOne('SELECT id FROM customers WHERE phone = ?', [data.phone]);
      if (!customer) {
        const custRes = await tx.execute(
          'INSERT INTO customers (name, phone, address, is_wholesale) VALUES (?, ?, ?, ?)',
          [data.customer_name, data.phone, data.address, data.source === 'wholesale' ? 1 : 0]
        );
        customer = { id: custRes.insertId };
      }

      const prefix = settings.order_prefix || 'AS-';
      const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const orderNumber = `${prefix}${dateStr}-${rand}`;

      const ordRes = await tx.execute(
        `INSERT INTO orders
         (order_number, customer_id, customer_name, phone, address, area, note, coupon_code, subtotal, discount, delivery_fee, total, status, source, whatsapp_sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, NOW())`,
        [
          orderNumber,
          customer.id,
          data.customer_name,
          data.phone,
          data.address,
          data.area,
          data.note,
          appliedCoupon,
          subtotal,
          discount,
          deliveryFee,
          total,
          data.source
        ]
      );
      const orderId = ordRes.insertId;

      for (const li of lineSnapshots) {
        await tx.execute(
          'INSERT INTO order_items (order_id, product_id, variant_id, name_snapshot, price_snapshot, quantity) VALUES (?, ?, ?, ?, ?, ?)',
          [orderId, li.productId, li.variantId, li.nameSnapshot, li.priceSnapshot, li.quantity]
        );
      }

      await tx.execute(
        'INSERT INTO order_status_history (order_id, from_status, to_status, note) VALUES (?, NULL, ?, ?)',
        [orderId, 'new', 'Order created via WhatsApp checkout']
      );

      return {
        orderId,
        orderNumber,
        subtotal,
        discount,
        deliveryFee,
        total,
        items: lineSnapshots
      };
    });

    broadcastAdminEvent('new_order', {
      orderId: result.orderId,
      orderNumber: result.orderNumber,
      customerName: data.customer_name,
      total: result.total
    });

    res.status(201).json(result);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

export default router;
