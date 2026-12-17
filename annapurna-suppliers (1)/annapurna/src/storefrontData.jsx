import { createContext, useContext, useState, useEffect } from 'react';
import { CATS as STATIC_CATS, P as STATIC_P, SLIDES as STATIC_SLIDES } from './data.js';

const StorefrontContext = createContext(null);

const DEFAULT_SETTINGS = {
  store_name: 'Annapurna Suppliers',
  announcement_text: 'Free delivery in Kathmandu Valley on orders above Rs. 2,000',
  opening_hours: 'Open daily: 7:00 AM – 8:00 PM',
  free_delivery_threshold: '2000',
  whatsapp_number: '9779801032139',
  whatsapp_display: '+977 980-1032139',
  contact_email: 'hello@annapurnasuppliers.example',
  contact_address: 'Kathmandu Valley, Nepal',
  footer_description: 'Your one-stop shop for fresh snacks, cold drinks, groceries and daily essentials in Kathmandu Valley. Trusted by households and retailers.'
};

export function StorefrontProvider({ children }) {
  const [products, setProducts] = useState(STATIC_P);
  const [categories, setCategories] = useState(STATIC_CATS);
  const [banners, setBanners] = useState(STATIC_SLIDES);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(false);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!import.meta.env.DEV && !import.meta.env.VITE_API_URL) {
      return;
    }
    let cancelled = false;
    async function loadAll() {
      try {
        const [pRes, cRes, bRes, sRes] = await Promise.all([
          fetch('/api/products'),
          fetch('/api/categories'),
          fetch('/api/banners'),
          fetch('/api/settings')
        ]);
        if (cancelled) return;
        const isJson = r => r.ok && (r.headers.get('content-type') || '').includes('application/json');
        if (isJson(pRes)) {
          const pj = await pRes.json();
          if (Array.isArray(pj.products) && pj.products.length) setProducts(pj.products);
        }
        if (isJson(cRes)) {
          const cj = await cRes.json();
          if (Array.isArray(cj.categories) && cj.categories.length) {
            setCategories(cj.categories.map(c => [c.slug, c.name, c.image || '/Image/image.png']));
          }
        }
        if (isJson(bRes)) {
          const bj = await bRes.json();
          if (Array.isArray(bj.banners) && bj.banners.length) {
            setBanners(bj.banners.map(b => ({
              title: b.title,
              sub: b.subtitle,
              cta: b.cta_text || 'Shop Now',
              img: b.image,
              to: (b.cta_link || '#products').replace(/^#/, '')
            })));
          }
        }
        if (isJson(sRes)) {
          const sj = await sRes.json();
          if (sj.settings) setSettings(prev => ({ ...prev, ...sj.settings }));
        }
        setLive(isJson(pRes));
      } catch {
        // Safe fallback to static data if API is offline
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadAll();
    return () => { cancelled = true; };
  }, []);

  const catLabel = slug => (categories.find(c => c[0] === slug) || [])[1] || slug;

  return (
    <StorefrontContext.Provider value={{ products, categories, banners, settings, loading, live, catLabel }}>
      {children}
    </StorefrontContext.Provider>
  );
}

export function useStorefront() {
  return useContext(StorefrontContext);
}
