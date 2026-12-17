import path from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import dotenv from 'dotenv';
import { query, queryOne, withTransaction } from '../src/db.js';
import { CATS, P, SLIDES } from '../../src/data.js';

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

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

  await withTransaction(async tx => {
    const catIdBySlug = new Map();
    for (let idx = 0; idx < CATS.length; idx++) {
      const [slug, name, image] = CATS[idx];
      const existing = await tx.queryOne('SELECT id FROM categories WHERE slug = ?', [slug]);
      if (existing) {
        catIdBySlug.set(slug, existing.id);
      } else {
        const res = await tx.execute(
          'INSERT INTO categories (name, slug, image, sort_order, is_active) VALUES (?, ?, ?, ?, 1)',
          [name, slug, image, idx + 1]
        );
        catIdBySlug.set(slug, res.insertId);
      }
    }

    for (const prod of P) {
      const catId = catIdBySlug.get(prod.cat);
      if (!catId) continue;
      const sku = `AS-${String(prod.id).padStart(4, '0')}`;
      const slug = `${slugify(prod.name)}-${prod.id}`;
      const existing = await tx.queryOne('SELECT id FROM products WHERE id = ? OR sku = ?', [prod.id, sku]);
      if (!existing) {
        await tx.execute(
          `INSERT INTO products
           (id, sku, name, slug, category_id, brand, description, price, old_price, stock, low_stock_threshold, unit, popularity, is_active, is_featured, is_trending, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 15, ?, ?, 1, ?, ?, ?)`,
          [
            prod.id,
            sku,
            prod.name,
            slug,
            catId,
            prod.brand || '',
            prod.desc || null,
            prod.price,
            prod.old > 0 ? prod.old : null,
            prod.stock,
            prod.weight || '',
            prod.pop || 50,
            prod.pop >= 85 ? 1 : 0,
            prod.pop >= 70 ? 1 : 0,
            admin.id
          ]
        );
        await tx.execute(
          'INSERT INTO product_images (product_id, url, alt, sort_order) VALUES (?, ?, ?, 0)',
          [prod.id, prod.img, prod.name]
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
