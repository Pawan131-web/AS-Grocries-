import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import dotenv from 'dotenv';
import { query, queryOne, withTransaction } from '../src/db.js';

const SLIDES = [
  { title: 'Refresh Your Day', sub: 'Cold drinks and juices for every thirst.', cta: 'Shop Cold Drinks', img: '/Image/34e79cf59224ac81fa60a59649ba961f.jpg', to: 'products-drinks' },
  { title: 'Everyday Essentials', sub: 'Groceries and household items delivered fresh.', cta: 'Shop Essentials', img: '/Image/0ecd0786e139032ab1002d7e4dfda72a.jpg', to: 'products' },
  { title: 'Snacks & Sweet Treats', sub: 'Chips, biscuits and chocolates your family loves.', cta: 'Shop Snacks', img: '/Image/1104045bb1f71e45f3742323117d13af.jpg', to: 'products-chocolate-sweetners' },
  { title: 'New Arrivals Weekly', sub: 'Discover the latest snacks, teas and daily staples.', cta: 'Shop New Arrivals', img: '/Image/70917e6c6db97bb3f01bb7975e2bdf9f.jpg', to: 'products-new' }
];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const slugify = str => String(str).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const DEFAULT_SETTINGS = {
  store_name: 'Annapurna Suppliers',
  logo_url: '/Image/logo-transparent.png',
  currency: 'Rs.',
  announcement_text: 'Free delivery in Kathmandu Valley on orders above Rs. 2,000',
  free_delivery_threshold: '2000',
  opening_hours: 'Open daily: 7:00 AM – 8:00 PM',
  whatsapp_number: '9779801032139',
  whatsapp_display: '+977 980-1032139',
  contact_email: 'hello@annapurnasuppliers.example',
  contact_address: 'Kathmandu Valley, Nepal',
  delivery_info: 'Same-day delivery inside Ring Road. Delivery charge confirmed on WhatsApp.',
  delivery_areas: JSON.stringify([
    { area: 'Kathmandu Inside Ring Road', fee: 50 },
    { area: 'Kathmandu Outside Ring Road', fee: 100 },
    { area: 'Lalitpur / Patan', fee: 80 },
    { area: 'Bhaktapur', fee: 120 }
  ]),
  social_whatsapp: 'https://wa.me/9779801032139',
  social_facebook: '#contact',
  social_instagram: '#contact',
  footer_description: 'Your one-stop shop for fresh snacks, cold drinks, groceries and daily essentials in Kathmandu Valley. Trusted by households and retailers.',
  order_prefix: 'AS-'
};

async function run() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPass = process.env.SEED_ADMIN_PASSWORD || '';
  const adminName = (process.env.SEED_ADMIN_NAME || 'Super Admin').trim();

  if (!adminEmail || adminPass.length < 12) {
    throw new Error('SEED_ADMIN_EMAIL and a 12+ character SEED_ADMIN_PASSWORD must be set in server/.env');
  }

  let admin = await queryOne('SELECT id FROM admins WHERE email = ?', [adminEmail]);
  if (!admin) {
    const hash = await argon2.hash(adminPass, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
    const res = await query(
      'INSERT INTO admins (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
      [adminName, adminEmail, hash, 'super_admin']
    );
    admin = { id: res.insertId };
    console.log(`Created super_admin: ${adminEmail}`);
  } else {
    console.log(`Super admin already exists: ${adminEmail}`);
  }

  const catalogRaw = await fs.readFile(path.resolve(__dirname, '../data/kathmandu_catalog.json'), 'utf8');
  const { categories: K_CATS, products: K_PRODS } = JSON.parse(catalogRaw);

  await withTransaction(async tx => {
    const catIdBySlug = new Map();
    for (let idx = 0; idx < K_CATS.length; idx++) {
      const c = K_CATS[idx];
      const existing = await tx.queryOne('SELECT id FROM categories WHERE slug = ?', [c.slug]);
      if (existing) {
        catIdBySlug.set(c.slug, existing.id);
        if (c.image && c.image.startsWith('/Image/catalog/')) {
          await tx.execute('UPDATE categories SET image = ? WHERE id = ?', [c.image, existing.id]);
        }
      } else {
        const res = await tx.execute(
          'INSERT INTO categories (name, slug, image, sort_order, is_active) VALUES (?, ?, ?, ?, 1)',
          [c.name, c.slug, c.image || '', idx + 1]
        );
        catIdBySlug.set(c.slug, res.insertId);
      }
    }

    for (let idx = 0; idx < K_PRODS.length; idx++) {
      const prod = K_PRODS[idx];
      const catId = catIdBySlug.get(prod.cat);
      if (!catId) continue;
      const sku = prod.sku || `KS-${prod.sourceId || idx + 1}`;
      const slug = prod.slug || `${slugify(prod.name)}-${idx + 1}`;
      const existing = await tx.queryOne('SELECT id FROM products WHERE sku = ? OR slug = ?', [sku, slug]);
      if (!existing) {
        const res = await tx.execute(
          `INSERT INTO products
           (sku, name, slug, category_id, brand, description, price, old_price, stock, low_stock_threshold, unit, popularity, is_active, is_featured, is_trending, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 15, ?, ?, 1, ?, ?, ?)`,
          [
            sku,
            prod.name.slice(0, 200),
            slug.slice(0, 200),
            catId,
            (prod.brand || '').slice(0, 120),
            prod.desc || null,
            prod.price,
            prod.old > 0 ? prod.old : null,
            prod.stock ?? 50,
            (prod.weight || '').slice(0, 60),
            idx < 24 ? 90 : 55,
            idx < 12 ? 1 : 0,
            idx < 24 ? 1 : 0,
            admin.id
          ]
        );
        const productId = res.insertId;
        const imgs = Array.isArray(prod.images) && prod.images.length ? prod.images : [prod.img];
        for (let imIdx = 0; imIdx < imgs.length; imIdx++) {
          if (!imgs[imIdx]) continue;
          await tx.execute(
            'INSERT INTO product_images (product_id, url, alt, sort_order) VALUES (?, ?, ?, ?)',
            [productId, imgs[imIdx], prod.name.slice(0, 200), imIdx]
          );
        }
      } else if (prod.img && prod.img.startsWith('/Image/catalog/')) {
        await tx.execute(
          'UPDATE product_images SET url = ? WHERE product_id = ? AND sort_order = 0',
          [prod.img, existing.id]
        );
      }
    }

    const bannerCount = await tx.queryOne('SELECT COUNT(*) AS cnt FROM banners');
    if (!bannerCount || bannerCount.cnt === 0) {
      for (let i = 0; i < SLIDES.length; i++) {
        const s = SLIDES[i];
        await tx.execute(
          'INSERT INTO banners (title, subtitle, image, cta_text, cta_link, sort_order, tint, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
          [s.title, s.sub, s.img, s.cta, `#${s.to}`, i + 1, '#FFFFFF']
        );
      }
    }

    for (const [key, val] of Object.entries(DEFAULT_SETTINGS)) {
      await tx.execute(
        'INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = setting_value',
        [key, val]
      );
    }
  });

  console.log('Seed completed: categories, products, banners, and site settings imported.');
  process.exit(0);
}

run().catch(err => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
