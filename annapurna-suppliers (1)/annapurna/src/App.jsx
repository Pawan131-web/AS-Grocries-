import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'framer-motion';
import {
  Search, ShoppingCart, Heart, Menu, Check, Truck, Shield,
  MessageCircle, Eye, Plus, Minus, X, Share2, Play, Pause, ChevronLeft, ChevronRight, ArrowUp, ArrowRight, Trash2
} from 'lucide-react';
import { rs, BRANDS, IMG, load, save, go } from './data.js';
import { useCart, cartKey } from './cartStore.jsx';
import { useStorefront } from './storefrontData.jsx';
import { ThemeToggle, ThemePills } from './theme.jsx';

function openWhatsAppUrl(url) {
  const w = window.open(url, '_blank');
  if (w) {
    try { w.opener = null; } catch {}
  } else {
    window.location.href = url;
  }
}

async function submitWhatsAppOrder({ items, subtotal, customerName, phone, area, address, note, couponCode, whatsappNumber = '9779801032139' }) {
  const buildWaUrl = (orderNumber, finalTotal, disc) => {
    const lines = [
      orderNumber ? `Hello Annapurna Suppliers, I would like to place an order (Order #${orderNumber}):` : 'Hello Annapurna Suppliers, I would like to place an order:',
      '',
      ...items.map(it => `- ${it.name} x ${it.quantity} (${rs(it.price * it.quantity)})`)
    ];
    if (disc > 0) lines.push('', `Coupon Discount: -${rs(disc)}`);
    lines.push('', `Grand Total: ${rs(finalTotal)}`);
    if (customerName && customerName.trim()) lines.push(`Name: ${customerName.trim()}`);
    if (phone && phone.trim()) lines.push(`Phone: ${phone.trim()}`);
    if (area && area.trim()) lines.push(`Area: ${area.trim()}`);
    if (address && address.trim()) lines.push(`Address: ${address.trim()}`);
    if (note && note.trim()) lines.push(`Note: ${note.trim()}`);
    const cleanNum = String(whatsappNumber || '9779801032139').replace(/[^\d]/g, '') || '9779801032139';
    return `https://wa.me/${cleanNum}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  if (!import.meta.env.DEV && !import.meta.env.VITE_API_URL) {
    openWhatsAppUrl(buildWaUrl(null, subtotal, 0));
    return null;
  }

  const win = window.open('', '_blank');
  if (win) {
    try { win.opener = null; } catch {}
  }
  let orderNumber = null;
  let serverTotal = subtotal;
  let discount = 0;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2800);
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        customer_name: (customerName || '').trim() || 'WhatsApp Customer',
        phone: (phone || '').trim() || '9800000000',
        area: (area || '').trim() || 'Kathmandu Valley',
        address: (address || '').trim(),
        note: (note || '').trim(),
        coupon_code: (couponCode || '').trim() || undefined,
        source: 'web',
        items: items.map(it => ({
          productId: Number(it.id),
          variantId: it.variantId || undefined,
          quantity: Number(it.quantity) || 1
        }))
      })
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      orderNumber = data.orderNumber || null;
      if (typeof data.total === 'number') serverTotal = data.total;
      if (typeof data.discount === 'number') discount = data.discount;
    }
  } catch {
    // API offline or timed out: still open WhatsApp immediately
  }

  const waUrl = buildWaUrl(orderNumber, serverTotal, discount);
  if (win && !win.closed) {
    win.location.href = waUrl;
  } else {
    openWhatsAppUrl(waUrl);
  }
  return orderNumber;
}

const ADMIN_PATH = import.meta.env.VITE_ADMIN_PATH || '/ctrl-k9m4x7q2p8v1';
const LazyAdminApp = lazy(() => import('./admin/AdminApp.jsx'));

const GRID_VARIANTS = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09 } }
};

const CARD_VARIANTS = {
  hidden: { opacity: 0.1, y: 26, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.85, ease: [0.22, 1, 0.36, 1] } }
};

const getWeight = p => {
  if (p.weight) return p.weight;
  const m = p.name.match(/(\d+(?:\.\d+)?\s*(?:kg|g|ml|L)|Pack of \d+|x\d+)/i);
  return m ? m[1] : '';
};

function EmptyCartArt() {
  return <motion.svg width="72" height="72" viewBox="0 0 72 72" fill="none" aria-hidden="true" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.35 }}>
    <circle cx="36" cy="36" r="34" fill="var(--surface-alt)" />
    <motion.path d="M21 26h4l4 20h17l4-14H28" stroke="var(--accent-text)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, ease: 'easeOut' }} />
    <circle cx="31" cy="52" r="2.5" fill="var(--text)" />
    <circle cx="44" cy="52" r="2.5" fill="var(--text)" />
  </motion.svg>;
}

function PageLoader({ show }) {
  return <AnimatePresence>
    {show && <motion.div className="page-loader" role="status" aria-label="Loading Annapurna Suppliers" initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: 'easeOut' }}>
      <motion.img
        src="/Image/logo-transparent.webp"
        alt="Annapurna Suppliers"
        className="page-loader-logo"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: [0.96, 1.05, 1], y: [0, -5, 0] }}
        transition={{ duration: 0.85, ease: 'easeInOut' }}
      />
    </motion.div>}
  </AnimatePresence>;
}

function RevealSection({ children, className = 's', ...rest }) {
  return <motion.section className={className} initial={{ opacity: 0.1, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.01, margin: '40px 0px' }} transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }} {...rest}>{children}</motion.section>;
}

/* Brand logo with light (footer) and dark (header) variants */
function Logo({ variant = 'dark' }) {
  return <a href="#home" className={`logo logo-${variant}`} aria-label="Annapurna Suppliers home" onClick={e => {
    if ((location.hash.slice(1) || 'home') === 'home') e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }}>
    <img src="/Image/logo-transparent.webp" alt="Annapurna Suppliers logo" className="logo-mark" />
    <span className="logo-text">
      <strong>ANNAPURNA</strong>
      <strong>SUPPLIERS</strong>
    </span>
  </a>;
}

/* Consistent 1.75px stroke iconography */
function SearchIcon() { return <Search size={18} strokeWidth={1.8} aria-hidden="true" /> }

function WhatsAppIcon({ size = 30 }) { return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#25d366" /><path d="M16 7.5a8.4 8.4 0 0 0-7.2 12.7L7.7 24l3.9-1a8.4 8.4 0 1 0 4.4-15.5zm4.6 11.7c-.2.6-1.1 1.1-1.6 1.2-.4.1-1 .1-1.6-.1a14 14 0 0 1-1.5-.5c-2.6-1.1-4.3-3.7-4.4-3.9-.1-.2-1.1-1.4-1.1-2.7s.7-1.9.9-2.2c.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.4.2.5.7 1.7.8 1.9.1.1.1.3 0 .5-.1.1-.1.3-.3.4l-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 1.9 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1.2-.2.7-.8.9-1.1.2-.3.4-.2.6-.1.3.1 1.6.8 1.9.9.3.1.5.2.5.3.1.2.1.8-.1 1.4z" fill="#fff" /></svg> }

function CartIcon({ size = 22 }) { return <ShoppingCart size={size} strokeWidth={1.8} aria-hidden="true" /> }

function HeartIcon({ filled }) { return <Heart size={18} strokeWidth={1.8} fill={filled ? 'var(--accent-text)' : 'none'} stroke={filled ? 'var(--accent-text)' : 'currentColor'} aria-hidden="true" /> }

function MenuIcon() { return <Menu size={22} strokeWidth={1.8} aria-hidden="true" /> }

function CheckIcon() { return <Check size={16} strokeWidth={1.8} aria-hidden="true" /> }

function TruckIcon() { return <Truck size={16} strokeWidth={1.8} aria-hidden="true" /> }

function ShieldIcon() { return <Shield size={16} strokeWidth={1.8} aria-hidden="true" /> }

/* Reusable product card reading directly from CartProvider */
function Card({ p, onView, onWish, wish = [] }) {
  const { getItemQty, addItem, increment, decrement } = useCart();
  const { catLabel } = useStorefront();
  const wished = wish.includes(p.id);
  const qty = getItemQty(p.id);
  const key = cartKey(p.id);
  const disc = p.old > p.price ? Math.round(((p.old - p.price) / p.old) * 100) : 0;
  const weight = getWeight(p);
  return <motion.article className="card" variants={CARD_VARIANTS} whileHover={{ y: -3 }} transition={{ duration: 0.2 }} onClick={() => go('product-' + p.id)}>
    {(disc > 0 || p.isNew === 1) && <div className="card-badges">
      {disc > 0 && <span className="off">-{disc}%</span>}
      {p.isNew === 1 && <span className="badge-new">New</span>}
    </div>}
    <motion.button type="button" className="wish" whileTap={{ scale: 0.85 }} animate={{ scale: wished ? [1, 1.28, 1] : 1 }} transition={{ duration: 0.25 }} onClick={e => { e.stopPropagation(); onWish(p.id); }} aria-label={wished ? `Remove ${p.name} from wishlist` : `Save ${p.name} to wishlist`} aria-pressed={wished}><HeartIcon filled={wished} /></motion.button>
    <div className="img">
      <img src={p.img} alt={p.name} decoding="async" onError={e => {
        const cur = e.currentTarget;
        if (cur.src.includes('/Image/catalog/') && !cur.src.endsWith('.webp') && !cur.dataset.triedWebp) {
          cur.dataset.triedWebp = '1';
          cur.src = cur.src.replace(/\.[a-z]+(\?.*)?$/i, '.webp');
          return;
        }
        cur.onerror = null;
        cur.src = '/Image/0ecd0786e139032ab1002d7e4dfda72a.jpg';
      }} />
      {onView && <button type="button" className="qv-btn" onClick={e => { e.stopPropagation(); onView(p); }}><Eye size={13} style={{ marginRight: 4, verticalAlign: '-2px' }} />Quick view</button>}
    </div>
    <div className="b">
      <span className="card-cat">{p.brand} · {catLabel(p.cat)}</span>
      <h3><a href={'#product-' + p.id} onClick={e => e.stopPropagation()}>{p.name}</a></h3>
      {weight && <span className="card-weight">{weight}</span>}
      <div className="card-price">
        <span className="price">{rs(p.price)}</span>
        {p.old > p.price && <span className="old">{rs(p.old)}</span>}
      </div>
      <div className="acts" onClick={e => e.stopPropagation()}>
        {qty > 0 ? (
          <motion.div className="card-stepper" layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.15 }} aria-label={`Quantity for ${p.name}`}>
            <motion.button type="button" whileTap={{ scale: 0.86 }} onClick={() => decrement(key)} aria-label={`Decrease quantity of ${p.name}`}><Minus size={14} /></motion.button>
            <motion.span key={qty} initial={{ y: -5, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.14 }}>{qty}</motion.span>
            <motion.button type="button" whileTap={{ scale: 0.86 }} onClick={() => increment(key)} aria-label={`Increase quantity of ${p.name}`}><Plus size={14} /></motion.button>
          </motion.div>
        ) : (
          <motion.button type="button" className="btn sm dark" layout whileTap={{ scale: 0.97 }} disabled={!p.stock} onClick={() => addItem(p, 1)}>{p.stock ? 'Add to cart' : 'Sold out'}</motion.button>
        )}
      </div>
    </div>
  </motion.article>
}

const HERO_EXTRA_SLIDES = [
  { title: 'Chocolates & Candies', sub: 'Rich milk chocolates and sweet treats for every occasion.', cta: 'Shop Chocolates', img: IMG.chocDisplay, to: 'products-chocolates' },
  { title: 'Instant Foods & Noodles', sub: 'Quick-cook noodles and pantry favorites ready to deliver.', cta: 'Shop Instant Foods', img: IMG.noodles, to: 'products-instant' },
  { title: 'Energy & Refreshments', sub: 'Chilled energy drinks and sodas stocked fresh every day.', cta: 'Shop Cold Drinks', img: IMG.redbull, to: 'products-cold-drinks' },
  { title: 'Crispy Chips & Crunch', sub: 'Salted chips, corn puffs, and party packs for any gathering.', cta: 'Shop Snacks', img: IMG.laysShelf, to: 'products-snacks' },
  { title: 'Chilled Beverages & Juices', sub: 'Fruit juices, lemon sodas, and cold drinks ready to dispatch.', cta: 'Shop Juices', img: IMG.drinksFridge, to: 'products-juices' },
  { title: 'Chocolate Bars & Gifts', sub: 'Popular bars and sweet packs for home and retail counters.', cta: 'Shop Chocolates', img: IMG.snickers, to: 'products-chocolates' }
];
const HERO_PILLS = [
  'Cold Drinks & Juices',
  'Everyday Essentials',
  'Snacks & Sweet Treats',
  'New Stock Weekly',
  'Chocolates & Candies',
  'Instant Foods',
  'Energy Drinks',
  'Chips & Crunch',
  'Chilled Beverages',
  'Sweet Bars & Packs'
];

/* Clean white-based Hero card with full-bleed blended photo */
function Slider() {
  const { banners, settings } = useStorefront();
  const slides = useMemo(
    () => (banners.length >= 6 ? banners : [...banners, ...HERO_EXTRA_SLIDES.slice(0, Math.max(0, 10 - banners.length))]),
    [banners]
  );
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI(x => (x + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [i, paused, slides.length]);

  const onMove = e => {
    if (reduceMotion || window.innerWidth <= 780) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setMouse({
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 14,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * 14
    });
  };

  const s = slides[i % slides.length] || slides[0];
  const pill = HERO_PILLS[i % HERO_PILLS.length];

  return <section className="hero-sec" aria-label="Featured highlights">
    <div className="wrap">
      <div className="hero-grid">
        <div>
          <div className="hero-card" onMouseEnter={() => setPaused(true)} onMouseLeave={() => { setPaused(false); setMouse({ x: 0, y: 0 }); }} onMouseMove={onMove}>
            <div className="hero-left">
              <div className="hero-top-meta">
                <span className="hero-pill">{pill}</span>
                <span className="hero-hours">Kathmandu Valley · {settings.opening_hours || 'Open 7 AM – 8 PM'}</span>
              </div>
              <motion.div key={i} initial={{ opacity: 0.25, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: 'easeOut' }}>
                <h1>{s.title}</h1>
                <p style={{ marginTop: 8 }}>{s.sub}</p>
              </motion.div>
              <div className="hero-ctas">
                <motion.a className="btn" href={'#' + s.to} whileTap={{ scale: 0.97 }}>{s.cta} <ArrowRight size={16} strokeWidth={1.8} className="btn-arrow" /></motion.a>
                <motion.a className="btn alt" href={`https://wa.me/${settings.whatsapp_number}?text=Hello%20Annapurna%20Suppliers%2C%20I%20would%20like%20to%20place%20an%20order.`} target="_blank" rel="noopener noreferrer" whileTap={{ scale: 0.97 }}>Order on WhatsApp</motion.a>
              </div>
              <div className="hero-points">
                <span><CheckIcon /> Fresh daily stock</span>
                <span><TruckIcon /> Kathmandu Valley delivery</span>
                <span><ShieldIcon /> Retail &amp; wholesale</span>
                <span><MessageCircle size={15} strokeWidth={1.8} /> Order on WhatsApp</span>
              </div>
            </div>
            <div className="hero-right">
              <motion.img
                key={i}
                src={s.img}
                alt={s.title}
                className="hero-right-img"
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0.4, scale: 1.03 }}
                animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: mouse.x, y: mouse.y, scale: [1.0, 1.035] }}
                transition={{ opacity: { duration: 0.35 }, x: { duration: 0.25 }, y: { duration: 0.25 }, scale: { duration: 6, ease: 'linear' } }}
              />
            </div>
          </div>
          <div className="hero-progress-row" role="tablist" aria-label="Slide indicators">
            {slides.map((sl, k) => (
              <button type="button" key={sl.title} className="hero-prog-btn" onClick={() => setI(k)} aria-label={`Go to slide ${k + 1}: ${sl.title}`} aria-selected={k === i}>
                {k === i && (
                  <motion.span
                    key={`prog-${i}-${paused}`}
                    className="hero-prog-fill"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: paused ? 0 : 1 }}
                    transition={{ duration: paused ? 0 : 6, ease: 'linear' }}
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  </section>;
}

/* Full-bleed seamless promo slider with infinite forward loop and hover details */
function PromoSlider() {
  return <section className="promo-tpl" aria-label="Annapurna Suppliers — Everything You Need, Every Day">
    <svg className="promo-tpl-mtn" viewBox="0 0 800 220" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0,220 L110,130 L185,170 L310,65 L410,145 L515,45 L640,155 L725,110 L800,220 Z" fill="rgba(255,255,255,0.035)" />
      <path d="M220,220 L350,95 L430,155 L535,60 L670,220 Z" fill="rgba(255,255,255,0.025)" />
    </svg>
    <div className="promo-tpl-left">
      <div className="promo-tpl-brand">
        <img src="/Image/logo-transparent.webp" alt="Annapurna Suppliers" className="promo-tpl-logo" />
        <span className="promo-tpl-sep" aria-hidden="true" />
        <div className="promo-tpl-btxt">
          <strong>Annapurna</strong>
          <span>— Suppliers —</span>
        </div>
      </div>
      <h2>Everything You Need,<br /><strong>Every Day.</strong></h2>
      <p>Snacks, cold drinks &amp; everyday groceries — all in one place.</p>
      <a href="#products" className="promo-tpl-cta">Shop All Products →</a>
    </div>
    <div className="promo-tpl-visuals">
      <img src="/Image/supplies-cut.webp" alt="Snacks, drinks and everyday groceries" className="promo-tpl-supplies" loading="lazy" />
      <img src="/Image/delivery-cut.webp" alt="Annapurna Suppliers delivery" className="promo-tpl-girl" loading="lazy" />
    </div>
  </section>;
}

/* Trust signal strip reinforcing reliability and fast ordering */
function TrustStrip() {
  return <div className="trust-strip" aria-label="Store guarantees">
    <div className="trust-item"><div className="trust-icon"><CheckIcon /></div><span><strong>Fresh Daily Stock</strong><small>Verified quality products</small></span></div>
    <div className="trust-item"><div className="trust-icon"><TruckIcon /></div><span><strong>Wholesale &amp; Retail</strong><small>Kathmandu Valley delivery</small></span></div>
    <div className="trust-item"><div className="trust-icon"><ShieldIcon /></div><span><strong>Fair Transparent Prices</strong><small>Direct supplier rates</small></span></div>
    <div className="trust-item"><div className="trust-icon"><WhatsAppIcon size={20} /></div><span><strong>Instant WhatsApp Order</strong><small>+977 980-1032139</small></span></div>
  </div>;
}

/* Bulk rates WhatsApp call-to-action */
function BulkCta() {
  return <RevealSection aria-label="Wholesale and bulk rates">
    <div className="bulk-cta">
      <div>
        <h2>Need bulk rates?</h2>
        <p>Stocking a retail store, cafe, or office pantry in Kathmandu Valley? Message us on WhatsApp for wholesale carton pricing and same-day dispatch.</p>
      </div>
      <motion.a className="btn btn-wa" whileTap={{ scale: 0.97 }} href="https://wa.me/9779801032139?text=Hello%20Annapurna%20Suppliers%2C%20I%20would%20like%20to%20inquire%20about%20bulk%20wholesale%20rates." target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={20} /> Get Wholesale Quote</motion.a>
    </div>
  </RevealSection>;
}

/* Hook: show poster image only when mobile Data Saver is active */
function useDataSaver() {
  const [saveData, setSaveData] = useState(() => Boolean(typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData));
  useEffect(() => {
    const conn = navigator.connection;
    if (!conn || !conn.addEventListener) return;
    const onC = () => setSaveData(Boolean(conn.saveData));
    conn.addEventListener('change', onC);
    return () => conn.removeEventListener('change', onC);
  }, []);
  return saveData;
}

/* Background video layer for editorial showcase banners */
function VideoBgLayer({ mp4, webm, poster, alt }) {
  const boxRef = useRef(null);
  const vidRef = useRef(null);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);
  const saveData = useDataSaver();

  useEffect(() => {
    if (saveData || !boxRef.current) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNear(true);
      const v = vidRef.current;
      if (!v) return;
      if (entry.isIntersecting) {
        v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      } else {
        v.pause();
        setPlaying(false);
      }
    }, { rootMargin: '150px', threshold: 0.15 });
    io.observe(boxRef.current);
    return () => io.disconnect();
  }, [saveData]);

  const toggle = () => {
    const v = vidRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  return <div className="video-banner-bg" ref={boxRef}>
    {saveData ? (
      <img src={poster} alt={alt} loading="lazy" />
    ) : (
      <video ref={vidRef} poster={poster} muted loop playsInline preload="metadata">
        {near && webm && <source src={webm} type="video/webm" />}
        {near && mp4 && <source src={mp4} type="video/mp4" />}
      </video>
    )}
  </div>;
}

/* Video 1: Editorial background-video banner after category row */
function FeatureVideoSection() {
  return <RevealSection aria-label="Fresh from our warehouse">
    <div className="video-banner" style={{ '--vb-bg': '#101B2D' }}>
      <div className="video-banner-body">
        <h2>Fresh From Our Warehouse, Ready Today.</h2>
        <p>Every order is hand-checked for freshness, packed securely for Kathmandu Valley roads, and dispatched straight from our counter.</p>
      </div>
      <VideoBgLayer mp4="/videos/ad-1-opt.mp4" webm="/videos/ad-1-opt.webm" poster="/videos/ad-1-poster.jpg" alt="Annapurna Suppliers fresh stock showcase" />
    </div>
  </RevealSection>;
}

/* Video 2: Wholesale and bulk orders editorial banner */
function WholesaleVideoSection() {
  return <RevealSection aria-label="Wholesale and bulk orders">
    <div className="video-banner" style={{ '--vb-bg': '#26421E' }}>
      <div className="video-banner-body">
        <h2>Wholesale &amp; Bulk Orders Made Simple.</h2>
        <p>Stocking a retail store, cafe, or office pantry in Kathmandu Valley? Get direct supplier carton rates with fast dispatch.</p>
        <div className="video-banner-acts">
          <motion.a className="btn btn-wa" whileTap={{ scale: 0.97 }} href="https://wa.me/9779801032139?text=Hello%20Annapurna%20Suppliers%2C%20I%20would%20like%20to%20inquire%20about%20wholesale%20bulk%20orders." target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={18} /> Get Wholesale Quote</motion.a>
          <motion.a href="#products" className="btn" whileTap={{ scale: 0.97 }}>Browse Catalog <ArrowRight size={16} strokeWidth={1.8} className="btn-arrow" /></motion.a>
        </div>
      </div>
      <VideoBgLayer mp4="/videos/ad-2-opt.mp4" webm="/videos/ad-2-opt.webm" poster="/videos/ad-2-poster.jpg" alt="Annapurna Suppliers wholesale and bulk delivery" />
    </div>
  </RevealSection>;
}

function Home(pr) {
  const { products, categories } = useStorefront();
  const trend = [...products].sort((a, b) => b.pop - a.pop).slice(0, 12);
  const pantry = products.filter(p => ['olive-oil', 'pasta', 'bakery', 'canned-foods', 'herbs-spices', 'ketchup-and-sauce', 'rice-and-grains'].includes(p.cat)).slice(0, 6);
  const drinksAndDairy = products.filter(p => ['drinks', 'tea-and-coffee', 'dairy', 'chocolate-sweetners', 'fruits'].includes(p.cat)).slice(0, 6);
  return <><Slider /><div className="wrap"><TrustStrip /></div>
    <div className="wrap"><RevealSection className="s cats-full"><div className="hd"><h2>Shop by Category</h2></div><div className="cats">{categories.map(c => <motion.a key={c[0]} className="cat" href={'#products-' + c[0]} whileHover={{ y: -4, scale: 1.04 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 360, damping: 20 }}><span className="cat-ring"><img src={c[2]} alt={c[1]} decoding="async" onError={e => { const cur = e.currentTarget; if (cur.src.includes('/Image/catalog/') && !cur.src.endsWith('.webp') && !cur.dataset.triedWebp) { cur.dataset.triedWebp = '1'; cur.src = cur.src.replace(/\.[a-z]+(\?.*)?$/i, '.webp'); return; } cur.onerror = null; cur.src = '/Image/0ecd0786e139032ab1002d7e4dfda72a.jpg'; }} /></span><span>{c[1]}</span></motion.a>)}</div></RevealSection></div>
    <div className="wrap">
      <FeatureVideoSection />
      <RevealSection><div className="hd"><h2>Trending Products</h2><a href="#products">View All Products →</a></div><motion.div className="grid" variants={GRID_VARIANTS} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.01, margin: '80px 0px' }}>{trend.map(p => <Card key={p.id} p={p} {...pr} />)}</motion.div></RevealSection>
      <RevealSection><PromoSlider /></RevealSection>
      <RevealSection><div className="hd"><h2>Pantry, Olive Oil &amp; Pasta</h2><a href="#products-olive-oil">View Olive Oil &amp; Pantry →</a></div><motion.div className="grid" variants={GRID_VARIANTS} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.01, margin: '80px 0px' }}>{pantry.map(p => <Card key={p.id} p={p} {...pr} />)}</motion.div></RevealSection>
      <RevealSection><div className="hd"><h2>Drinks, Dairy &amp; Sweet Treats</h2><a href="#products-drinks">View All Drinks &amp; Dairy →</a></div><motion.div className="grid" variants={GRID_VARIANTS} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.01, margin: '80px 0px' }}>{drinksAndDairy.map(p => <Card key={p.id} p={p} {...pr} />)}</motion.div></RevealSection>
      <WholesaleVideoSection />
    </div></>
}

function Products({ f, setF, ...pr }) {
  const { products, categories, catLabel } = useStorefront();
  const [inStockOnly, setInStockOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(24);
  const maxCatalogPrice = useMemo(() => Math.max(1050, Math.ceil(Math.max(0, ...products.map(p => p.price || 0)) / 500) * 500), [products]);
  const effectiveMax = f.max >= 25000 ? maxCatalogPrice : f.max;
  const brandList = useMemo(() => [...new Set(products.map(p => p.brand).filter(Boolean))].sort(), [products]);
  const list = useMemo(() => {
    let l = products.filter(p => (!f.cat || p.cat === f.cat) && (!f.brand || p.brand === f.brand) && (!inStockOnly || p.stock > 0) && p.price <= effectiveMax && p.name.toLowerCase().includes(f.q.toLowerCase()));
    const s = { popular: (a, b) => b.pop - a.pop, 'price-asc': (a, b) => a.price - b.price, 'price-desc': (a, b) => b.price - a.price, newest: (a, b) => b.isNew - a.isNew || b.id - a.id }[f.sort]; return l.sort(s)
  }, [products, f, inStockOnly, effectiveMax]);
  useEffect(() => { setPage(1); }, [f.q, f.cat, f.brand, f.max, f.sort, inStockOnly, perPage]);
  const totalPages = Math.max(1, Math.ceil(list.length / perPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * perPage;
  const pagedList = useMemo(() => list.slice(startIdx, startIdx + perPage), [list, startIdx, perPage]);
  const goToPage = p => {
    const next = Math.max(1, Math.min(totalPages, p));
    if (next === safePage) return;
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const pageNums = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const nums = [1];
    if (safePage > 3) nums.push('...');
    for (let i = Math.max(2, safePage - 1); i <= Math.min(totalPages - 1, safePage + 1); i++) nums.push(i);
    if (safePage < totalPages - 2) nums.push('...');
    nums.push(totalPages);
    return nums;
  }, [totalPages, safePage]);
  const u = (k, v) => { setBusy(true); setF({ ...f, [k]: v }); setTimeout(() => setBusy(false), 160); };
  return <div className="wrap"><div className="page-head"><h1 className="pt">{f.brand ? f.brand : f.cat ? catLabel(f.cat) : 'All Products'}</h1><span className="count-pill">{list.length} {list.length === 1 ? 'item' : 'items'}</span></div>
    <div className="shop"><aside className="filters" aria-label="Product filters">
      <label>Search<input type="text" value={f.q} onChange={e => u('q', e.target.value)} placeholder="Search products" /></label>
      <label>Category<select value={f.cat} onChange={e => u('cat', e.target.value)}><option value="">All Categories</option>{categories.map(c => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></label>
      <label>Brand<select value={f.brand} onChange={e => u('brand', e.target.value)}><option value="">All Brands</option>{brandList.map(b => <option key={b}>{b}</option>)}</select></label>
      <label>Max price: {rs(effectiveMax)}<input type="range" min="30" max={maxCatalogPrice} step="50" value={effectiveMax} onChange={e => u('max', +e.target.value)} /></label>
      <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={inStockOnly} onChange={e => setInStockOnly(e.target.checked)} style={{ width: 'auto' }} /><span>In stock only</span></label>
      <label>Sort by<select value={f.sort} onChange={e => u('sort', e.target.value)}><option value="popular">Popularity</option><option value="newest">Newest arrivals</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></label>
      <button type="button" className="btn alt sm" onClick={() => { setInStockOnly(false); setF({ q: '', cat: '', brand: '', max: maxCatalogPrice, sort: 'popular' }); }}>Reset filters</button></aside>
      <div>
        {list.length > 0 && <div className="shop-meta">
          <span>Showing <strong>{startIdx + 1}–{Math.min(startIdx + perPage, list.length)}</strong> of <strong>{list.length}</strong> products</span>
          <label className="shop-per-page">Per page
            <select value={perPage} onChange={e => setPerPage(+e.target.value)} aria-label="Products per page">
              <option value={12}>12</option>
              <option value={24}>24</option>
              <option value={48}>48</option>
              <option value={96}>96</option>
            </select>
          </label>
        </div>}
        {busy ? (
          <div className="grid grid-shop">{Array.from({ length: 8 }).map((_, idx) => <div className="skel-card" key={idx}><div className="skel" style={{ aspectRatio: '1/1' }} /><div className="skel" style={{ height: 14, width: '75%' }} /><div className="skel" style={{ height: 14, width: '45%' }} /></div>)}</div>
        ) : pagedList.length ? <>
          <div className="grid grid-shop">{pagedList.map(p => <Card key={p.id} p={p} {...pr} />)}</div>
          {totalPages > 1 && <nav className="shop-pagi" aria-label="Product pagination">
            <button type="button" className="pagi-btn pagi-nav" disabled={safePage <= 1} onClick={() => goToPage(safePage - 1)} aria-label="Previous page">
              <ChevronLeft size={16} strokeWidth={2} /> Prev
            </button>
            <div className="pagi-pages">
              {pageNums.map((n, idx) => n === '...' ? (
                <span key={`e-${idx}`} className="pagi-ellipsis" aria-hidden="true">…</span>
              ) : (
                <button key={n} type="button" className={`pagi-btn${n === safePage ? ' active' : ''}`} onClick={() => goToPage(n)} aria-current={n === safePage ? 'page' : undefined}>
                  {n}
                </button>
              ))}
            </div>
            <button type="button" className="pagi-btn pagi-nav" disabled={safePage >= totalPages} onClick={() => goToPage(safePage + 1)} aria-label="Next page">
              Next <ChevronRight size={16} strokeWidth={2} />
            </button>
          </nav>}
        </> : <div className="empty">No products match your filters.</div>}
      </div></div></div>
}

function Qty({ v, set, min = 1, max = 999, label = 'item', onDec, onInc }) {
  const [draft, setDraft] = useState(String(v));
  useEffect(() => { setDraft(String(v)); }, [v]);
  const commit = () => {
    const n = parseInt(draft, 10);
    if (!Number.isFinite(n) || n < min) {
      setDraft(String(v));
      return;
    }
    const clamped = Math.min(max, Math.max(min, n));
    set(clamped);
    setDraft(String(clamped));
  };
  return <div className="qty">
    <motion.button type="button" whileTap={{ scale: 0.86 }} onClick={() => (onDec ? onDec() : set(Math.max(min, v - 1)))} aria-label={`Decrease quantity of ${label}`}>−</motion.button>
    <input
      type="text"
      inputMode="numeric"
      className="qty-input"
      value={draft}
      aria-label={`Quantity of ${label}`}
      onChange={e => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
      onBlur={commit}
      onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
    />
    <motion.button type="button" whileTap={{ scale: 0.86 }} onClick={() => (onInc ? onInc() : set(Math.min(max, v + 1)))} aria-label={`Increase quantity of ${label}`}>+</motion.button>
  </div>;
}

function Detail({ p, onView, wish, onWish, onOpenCart, onSay }) {
  const { getItemQty, addItem, setQuantity, increment, decrement, removeItem } = useCart();
  const { products, catLabel, settings } = useStorefront();
  const [q, setQ] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);
  const [tab, setTab] = useState('desc');
  const [lightbox, setLightbox] = useState(false);
  const [variant, setVariant] = useState(0);
  const [packType, setPackType] = useState('retail');

  useEffect(() => { setQ(1); setImgIdx(0); setTab('desc'); setVariant(0); setPackType('retail'); setLightbox(false); }, [p && p.id]);

  useEffect(() => {
    if (!p) return;
    document.title = `${p.name} — Annapurna Suppliers`;
    let el = document.getElementById('product-jsonld');
    if (!el) {
      el = document.createElement('script');
      el.id = 'product-jsonld';
      el.type = 'application/ld+json';
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      image: [window.location.origin + p.img],
      sku: p.sku || String(p.id),
      brand: p.brand ? { '@type': 'Brand', name: p.brand } : undefined,
      description: p.desc || `${p.name} available at Annapurna Suppliers, Kathmandu Valley.`,
      offers: {
        '@type': 'Offer',
        priceCurrency: 'NPR',
        price: Number(p.price || 0),
        availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
      }
    });
    return () => {
      const cur = document.getElementById('product-jsonld');
      if (cur) cur.remove();
    };
  }, [p]);

  if (!p) return <div className="wrap empty"><h2>Product not found</h2><p>This product may have been removed or the link is incorrect.</p><a className="btn" href="#products">Back to shop</a></div>;

  const activeVariant = (p.variants && p.variants.length) ? p.variants[variant] : null;
  const itemKey = cartKey(p.id, activeVariant);
  const cartQty = getItemQty(p.id, activeVariant);
  const inCart = cartQty > 0;
  const displayQty = inCart ? cartQty : q;

  const imgs = (p.images && p.images.length ? p.images : [p.img]);
  const mainImg = imgs[imgIdx] || p.img;
  const sameCat = products.filter(x => x.cat === p.cat && x.id !== p.id);
  const extras = [...products].filter(x => x.id !== p.id && x.cat !== p.cat).sort((a, b) => b.pop - a.pop);
  const rel = [...sameCat, ...extras].slice(0, 6);
  const stockTone = p.stock ? (p.stock < 25 ? 'low' : 'in') : 'out';
  const hasDisc = p.old > p.price;
  const saveRs = hasDisc ? p.old - p.price : 0;
  const savePct = hasDisc ? Math.round((saveRs / p.old) * 100) : 0;

  const orderDetailOnWhatsApp = () => {
    if (packType === 'wholesale') {
      const msg = encodeURIComponent(`Hello Annapurna Suppliers, I would like wholesale/carton rates for:\n- ${p.name} (Qty: ${displayQty} cartons/packs)`);
      window.open(`https://wa.me/${settings.whatsapp_number}?text=${msg}`, '_blank', 'noopener,noreferrer');
      return;
    }
    submitWhatsAppOrder({
      items: [{ id: p.id, variantId: activeVariant || undefined, name: activeVariant ? `${p.name} (${activeVariant})` : p.name, price: p.price, quantity: displayQty }],
      subtotal: p.price * displayQty,
      whatsappNumber: settings.whatsapp_number
    });
  };

  const shareProduct = () => {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: p.name, url }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => onSay && onSay('Link copied')).catch(() => {});
    }
  };

  const specRows = [
    ['Brand', p.brand],
    ['Category', catLabel(p.cat)],
    ['Weight / Size', p.weight],
    ['Availability', p.stock ? `${p.stock} units available` : 'Out of stock'],
    ['Shelf Life', p.shelfLife],
    ['Origin', p.origin],
    ['Storage', p.storage],
    ['Ingredients', p.ingredients]
  ].filter(([, val]) => Boolean(val));

  return <div className="wrap" style={{ paddingTop: 28, paddingBottom: 72 }}>
    <div className="pdp-grid">
      <div className="pdp-gallery">
        <div className="pdp-main" onClick={() => setLightbox(true)} role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setLightbox(true)} aria-label={`Zoom ${p.name}`}>
          <img src={mainImg} alt={p.name} />
        </div>
        {imgs.length > 1 && <div className="pdp-thumbs">
          {imgs.map((src, idx) => <button type="button" key={idx} className={'pdp-thumb' + (idx === imgIdx ? ' on' : '')} onClick={() => setImgIdx(idx)} aria-label={`View image ${idx + 1}`}><img src={src} alt="" /></button>)}
        </div>}
      </div>
      <div className="pdp-sticky">
        <p className="pdp-meta">{catLabel(p.cat)} · {p.brand}</p>
        <h1 className="pdp-title">{p.name}</h1>
        <div className="pdp-price-row">
          <span className="price">{rs(p.price)}</span>
          {hasDisc && <span className="old">{rs(p.old)}</span>}
          {hasDisc && <span className="pdp-save">You save {rs(saveRs)} ({savePct}%)</span>}
        </div>
        {inCart && (
          <div className="pdp-line-total">{rs(p.price)} × {cartQty} = {rs(p.price * cartQty)}</div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <span className={`stock-pill ${stockTone}`}>{p.stock ? (p.stock < 25 ? `Only ${p.stock} left` : 'In stock') : 'Sold out'}</span>
          {inCart && <span className="pdp-in-cart-badge"><Check size={14} strokeWidth={2.4} /> In your cart ({cartQty})</span>}
        </div>
        <div className="pdp-opt-group">
          <span className="pdp-opt-label">Order Option</span>
          <div className="pdp-variants" role="group" aria-label="Order option">
            <button type="button" className={'pdp-var' + (packType === 'retail' ? ' on' : '')} onClick={() => setPackType('retail')}>Single Unit (Retail)</button>
            <button type="button" className={'pdp-var' + (packType === 'wholesale' ? ' on' : '')} onClick={() => setPackType('wholesale')}>Carton / Wholesale</button>
          </div>
        </div>
        {p.variants && p.variants.length > 0 && <div className="pdp-opt-group">
          <span className="pdp-opt-label">Pack Size</span>
          <div className="pdp-variants" role="group" aria-label="Pack size">
            {p.variants.map((v, idx) => <button type="button" key={v} className={'pdp-var' + (variant === idx ? ' on' : '')} onClick={() => setVariant(idx)}>{v}</button>)}
          </div>
        </div>}
        <p className="pdp-short-desc">{p.desc || `${p.name} by ${p.brand}. Stocked fresh daily for retail and bulk store supply in Kathmandu Valley.`}</p>
        <div className="pdp-quick-specs">
          {p.weight && <div><small>Pack / Size</small><strong>{p.weight}</strong></div>}
          <div><small>Brand</small><strong>{p.brand}</strong></div>
          <div><small>Category</small><strong>{catLabel(p.cat)}</strong></div>
        </div>
        <div className="pdp-actions">
          {inCart ? (
            <>
              <Qty v={cartQty} min={1} max={p.stock} label={p.name} set={val => setQuantity(itemKey, val)} onDec={() => decrement(itemKey)} onInc={() => increment(itemKey)} />
              <motion.button type="button" className="btn btn-primary-lg" whileTap={{ scale: 0.97 }} onClick={onOpenCart}>Go to cart <ArrowRight size={16} strokeWidth={1.8} className="btn-arrow" /></motion.button>
              <motion.button type="button" className="btn alt" whileTap={{ scale: 0.97 }} onClick={() => removeItem(itemKey)}>Remove from cart</motion.button>
            </>
          ) : (
            <>
              <Qty v={q} min={1} max={Math.max(1, p.stock)} label={p.name} set={setQ} />
              <motion.button type="button" className="btn btn-primary-lg" whileTap={{ scale: 0.97 }} disabled={!p.stock} onClick={() => addItem(p, q, activeVariant)}>{p.stock ? 'Add to cart' : 'Sold out'}</motion.button>
            </>
          )}
        </div>
        {p.stock > 0 && (
          <div className="pdp-quick-adds" aria-label="Quick add quantities">
            {[1, 2, 5, 10].map(step => (
              <button
                type="button"
                key={step}
                className="pdp-qchip"
                disabled={inCart && cartQty >= p.stock}
                onClick={() => {
                  if (inCart) {
                    const next = Math.min(p.stock, cartQty + step);
                    if (next === cartQty) onSay && onSay('Max available');
                    else setQuantity(itemKey, next);
                  } else {
                    addItem(p, Math.min(p.stock, step), activeVariant);
                  }
                }}
              >+{step}</button>
            ))}
          </div>
        )}
        <div className="pdp-util-btns">
          <button type="button" className="btn btn-wa" onClick={orderDetailOnWhatsApp} style={{ gap: 8 }}><WhatsAppIcon size={18} /> Order on WhatsApp</button>
          <button type="button" className="btn alt" style={{ gap: 8 }} onClick={() => onWish(p.id)}><HeartIcon filled={wish.includes(p.id)} />{wish.includes(p.id) ? 'Saved' : 'Wishlist'}</button>
          <button type="button" className="btn ghost" style={{ gap: 6 }} onClick={shareProduct}><Share2 size={16} /> Share</button>
        </div>
        <div className="pdp-trust">
          <div><TruckIcon /> <span>Kathmandu Valley delivery (free above Rs. 2,000)</span></div>
          <div><CheckIcon /> <span>Fresh daily stock from Annapurna Suppliers</span></div>
          <div><ShieldIcon /> <span>Cash on delivery &amp; instant WhatsApp ordering</span></div>
        </div>
      </div>
    </div>
    <div className="pdp-tabs">
      <div className="pdp-tab-list" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'desc'} className={'pdp-tab' + (tab === 'desc' ? ' on' : '')} onClick={() => setTab('desc')}>Description</button>
        <button type="button" role="tab" aria-selected={tab === 'specs'} className={'pdp-tab' + (tab === 'specs' ? ' on' : '')} onClick={() => setTab('specs')}>Product details</button>
        <button type="button" role="tab" aria-selected={tab === 'deliv'} className={'pdp-tab' + (tab === 'deliv' ? ' on' : '')} onClick={() => setTab('deliv')}>Delivery &amp; returns</button>
      </div>
      {tab === 'desc' && <p style={{ color: 'var(--muted)', maxWidth: 720, lineHeight: 1.6 }}>{p.desc || `${p.name} by ${p.brand} (${catLabel(p.cat)}). Available for retail and wholesale orders in Kathmandu Valley.`}</p>}
      {tab === 'specs' && <div className="pdp-specs">{specRows.map(([k, v]) => <div className="pdp-spec" key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>}
      {tab === 'deliv' && <p style={{ color: 'var(--muted)', maxWidth: 720, lineHeight: 1.6 }}>Orders placed via WhatsApp are confirmed by our counter and delivered across Kathmandu Valley. Free delivery on orders above Rs. 2,000. Open daily 7:00 AM – 8:00 PM.</p>}
    </div>
    {rel.length > 0 && <section className="s"><div className="hd"><h2>You May Also Like</h2></div><div className="grid">{rel.map(r => <Card key={r.id} p={r} onView={onView} wish={wish} onWish={onWish} />)}</div></section>}
    {lightbox && <div className="lightbox" role="dialog" aria-modal="true" aria-label={p.name} onClick={() => setLightbox(false)}>
      <button type="button" className="lightbox-close" onClick={() => setLightbox(false)} aria-label="Close zoom"><X size={20} /></button>
      <img src={mainImg} alt={p.name} onClick={e => e.stopPropagation()} />
    </div>}
    <div className="pdp-mob-bar">
      <div>
        <strong className="price" style={{ fontSize: 18 }}>{rs(inCart ? p.price * cartQty : p.price)}</strong>
        {hasDisc && !inCart && <span className="old">{rs(p.old)}</span>}
      </div>
      {inCart ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Qty v={cartQty} min={1} max={p.stock} label={p.name} set={val => setQuantity(itemKey, val)} onDec={() => decrement(itemKey)} onInc={() => increment(itemKey)} />
          <button type="button" className="btn alt sm" onClick={() => removeItem(itemKey)}>Remove</button>
        </div>
      ) : (
        <button type="button" className="btn" disabled={!p.stock} onClick={() => addItem(p, q, activeVariant)}>{p.stock ? 'Add to cart' : 'Sold out'}</button>
      )}
    </div>
  </div>;
}

function CartDrawer({ open, onClose }) {
  const { items, totalUnits, subtotal, totalSavings, hasBlockingIssues, setQuantity, increment, decrement, removeItem, clearCart, acceptPrice, showToast } = useCart();
  const { settings } = useStorefront();
  const [confirmClear, setConfirmClear] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [coupon, setCoupon] = useState('');
  const [couponInfo, setCouponInfo] = useState(null);
  const drawerRef = useRef(null);

  useEffect(() => {
    if (!open) { setConfirmClear(false); return; }
    const prev = document.activeElement;
    const focusFirst = () => {
      const el = drawerRef.current;
      if (!el) return;
      const focusables = el.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])');
      if (focusables.length) focusables[0].focus();
    };
    const t = setTimeout(focusFirst, 40);
    const onKey = e => {
      if (e.key !== 'Tab' || !drawerRef.current) return;
      const focusables = Array.from(drawerRef.current.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])'));
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      removeEventListener('keydown', onKey);
      if (prev && prev.focus) prev.focus();
    };
  }, [open]);

  const applyCoupon = async () => {
    if (!coupon.trim()) return;
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: coupon.trim(), items: items.map(it => ({ productId: Number(it.id), variantId: it.variantId || undefined, quantity: it.quantity })) })
      });
      const data = await res.json();
      if (!res.ok) { setCouponInfo(null); showToast(data.error || 'Invalid coupon'); return; }
      setCouponInfo(data);
      showToast(`Coupon ${data.code} applied (-${rs(data.discount)})`);
    } catch {
      showToast('Unable to validate coupon offline');
    }
  };

  const handleWaOrder = () => {
    submitWhatsAppOrder({
      items,
      subtotal,
      customerName: custName,
      phone: custPhone,
      couponCode: couponInfo ? couponInfo.code : undefined,
      whatsappNumber: settings.whatsapp_number
    });
  };

  return <AnimatePresence>
    {open && <>
      <motion.div className="drawer-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden="true" />
      <motion.aside ref={drawerRef} className="cart-drawer" role="dialog" aria-modal="true" aria-label="Shopping cart" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 360, damping: 34 }}>
        <div className="cd-head">
          <h2>Your Cart ({totalUnits})</h2>
          <div className="cd-head-acts">
            {items.length > 0 && <button type="button" className="cd-clear-btn" onClick={() => setConfirmClear(true)}>Clear cart</button>}
            <button type="button" className="ib" onClick={onClose} aria-label="Close cart"><X size={20} strokeWidth={1.8} /></button>
          </div>
        </div>
        {confirmClear && (
          <div className="cd-confirm" role="alertdialog" aria-label="Confirm clear cart">
            <span>Remove all {items.length} {items.length === 1 ? 'item' : 'items'} from your cart?</span>
            <div className="cd-confirm-acts">
              <button type="button" className="btn sm alt" onClick={() => setConfirmClear(false)}>Cancel</button>
              <button type="button" className="btn sm" onClick={() => { clearCart(); setConfirmClear(false); }}>Clear cart</button>
            </div>
          </div>
        )}
        <div className="cd-body">
          {!items.length ? (
            <div className="empty" style={{ padding: '48px 16px' }}>
              <CartIcon size={44} />
              <p>Your cart is empty.</p>
              <a className="btn sm" href="#products" onClick={onClose}>Start shopping</a>
            </div>
          ) : (
            <AnimatePresence>
              {items.map(it => (
                <motion.div className="cd-item" key={it.key} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24 }}>
                  <a href={'#product-' + it.id} onClick={onClose}><img src={it.image} alt={it.name} /></a>
                  <div>
                    <a href={'#product-' + it.id} className="row-title" onClick={onClose}>{it.name}</a>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{it.unit ? `${it.unit} · ` : ''}{rs(it.price)} each</div>
                    <div className="price" style={{ fontSize: 14, marginTop: 2 }}>{rs(it.price * it.quantity)}</div>
                    {it.outOfStock && <div className="cd-issue">Out of stock — remove to continue</div>}
                    {it.priceChanged && <div className="cd-issue">Price updated ({rs(it.oldStoredPrice)} to {rs(it.price)}) <button type="button" onClick={() => acceptPrice(it.key)}>Accept</button></div>}
                    <button type="button" className="row-remove" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => removeItem(it.key)} aria-label={`Remove ${it.name}`}><Trash2 size={13} strokeWidth={1.8} /> Remove</button>
                  </div>
                  <Qty v={it.quantity} min={1} max={Math.max(1, it.maxStock)} label={it.name} set={val => setQuantity(it.key, val)} onDec={() => decrement(it.key)} onInc={() => increment(it.key)} />
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>
        {items.length > 0 && <div className="cd-foot">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--muted)' }}>
            <span>Items ({totalUnits} units)</span>
            <span>Delivery charge confirmed on WhatsApp</span>
          </div>
          {totalSavings > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, fontWeight: 700, color: 'var(--accent-text)' }}>
              <span>Total savings</span>
              <span>-{rs(totalSavings)}</span>
            </div>
          )}
          {couponInfo && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, fontWeight: 700, color: 'var(--success)' }}>
              <span>Coupon ({couponInfo.code})</span>
              <span>-{rs(couponInfo.discount)}</span>
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <input type="text" placeholder="Your name (optional)" value={custName} onChange={e => setCustName(e.target.value)} aria-label="Your name" style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--line)', fontSize: 12.5 }} />
            <input type="tel" placeholder="Phone (optional)" value={custPhone} onChange={e => setCustPhone(e.target.value)} aria-label="Phone number" style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--line)', fontSize: 12.5 }} />
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="text" placeholder="Coupon code" value={coupon} onChange={e => setCoupon(e.target.value)} aria-label="Coupon code" style={{ flex: 1, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--line)', fontSize: 12.5 }} />
            <button type="button" className="btn alt sm" onClick={applyCoupon}>Apply</button>
          </div>
          <div className="cart-sub" style={{ margin: 0 }}><span>Subtotal</span><span>{rs(Math.max(0, subtotal - (couponInfo ? couponInfo.discount : 0)))}</span></div>
          {hasBlockingIssues ? (
            <button type="button" className="btn" disabled>Resolve item notices to order</button>
          ) : (
            <button type="button" className="btn btn-wa" onClick={handleWaOrder} style={{ gap: 8 }}><WhatsAppIcon size={20} /> Order on WhatsApp</button>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn alt sm" style={{ flex: 1 }} onClick={onClose}>Continue shopping</button>
            <a className="btn ghost sm" href="#cart" onClick={onClose}>Full cart</a>
          </div>
        </div>}
      </motion.aside>
    </>}
  </AnimatePresence>;
}

function Cart() {
  const { items, totalUnits, subtotal, totalSavings, hasBlockingIssues, setQuantity, increment, decrement, removeItem, clearCart, acceptPrice, showToast } = useCart();
  const { settings } = useStorefront();
  const [confirmClear, setConfirmClear] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custArea, setCustArea] = useState('');
  const [coupon, setCoupon] = useState('');
  const [couponInfo, setCouponInfo] = useState(null);

  const applyCoupon = async () => {
    if (!coupon.trim()) return;
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: coupon.trim(), items: items.map(it => ({ productId: Number(it.id), variantId: it.variantId || undefined, quantity: it.quantity })) })
      });
      const data = await res.json();
      if (!res.ok) { setCouponInfo(null); showToast(data.error || 'Invalid coupon'); return; }
      setCouponInfo(data);
      showToast(`Coupon ${data.code} applied (-${rs(data.discount)})`);
    } catch {
      showToast('Unable to validate coupon offline');
    }
  };

  const handleWaOrder = () => {
    submitWhatsAppOrder({
      items,
      subtotal,
      customerName: custName,
      phone: custPhone,
      area: custArea,
      couponCode: couponInfo ? couponInfo.code : undefined,
      whatsappNumber: settings.whatsapp_number
    });
  };
  return <div className="wrap cart-wrap">
    <div className="page-head">
      <h1 className="pt">Shopping Cart ({totalUnits})</h1>
      {items.length > 0 && <button type="button" className="cd-clear-btn" onClick={() => setConfirmClear(true)}>Clear cart</button>}
    </div>
    {confirmClear && (
      <div className="cd-confirm" style={{ margin: '0 0 18px' }} role="alertdialog" aria-label="Confirm clear cart">
        <span>Remove all {items.length} {items.length === 1 ? 'item' : 'items'} from your cart?</span>
        <div className="cd-confirm-acts">
          <button type="button" className="btn sm alt" onClick={() => setConfirmClear(false)}>Cancel</button>
          <button type="button" className="btn sm" onClick={() => { clearCart(); setConfirmClear(false); }}>Clear cart</button>
        </div>
      </div>
    )}
    {!items.length ? <div className="empty"><EmptyCartArt /><p>Your cart is empty.</p><a className="btn" href="#products">Start shopping</a></div> : <>
      <div className="cart-list">{items.map(it => <div className="row" key={it.key}>
        <a href={'#product-' + it.id} className="img"><img src={it.image} alt={it.name} /></a>
        <div>
          <a href={'#product-' + it.id} className="row-title">{it.name}</a>
          <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{it.unit ? `${it.unit} · ` : ''}{rs(it.price)} each</div>
          <div className="price">{rs(it.price * it.quantity)}</div>
          {it.outOfStock && <div className="cd-issue">Out of stock — remove to continue</div>}
          {it.priceChanged && <div className="cd-issue">Price updated ({rs(it.oldStoredPrice)} to {rs(it.price)}) <button type="button" onClick={() => acceptPrice(it.key)}>Accept</button></div>}
          <button type="button" className="row-remove" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => removeItem(it.key)}><Trash2 size={13} strokeWidth={1.8} /> Remove</button>
        </div>
        <Qty v={it.quantity} min={1} max={Math.max(1, it.maxStock)} label={it.name} set={val => setQuantity(it.key, val)} onDec={() => decrement(it.key)} onInc={() => increment(it.key)} />
      </div>)}</div>
      <div className="cart-summary">
        {totalSavings > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontWeight: 700, color: 'var(--accent-text)' }}><span>Total savings</span><span>-{rs(totalSavings)}</span></div>}
        {couponInfo && <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontWeight: 700, color: 'var(--success)' }}><span>Coupon ({couponInfo.code})</span><span>-{rs(couponInfo.discount)}</span></div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginBottom: 12 }}>
          <input type="text" placeholder="Your name (optional)" value={custName} onChange={e => setCustName(e.target.value)} aria-label="Your name" style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid var(--line)', fontSize: 13.5 }} />
          <input type="tel" placeholder="Phone (optional)" value={custPhone} onChange={e => setCustPhone(e.target.value)} aria-label="Phone number" style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid var(--line)', fontSize: 13.5 }} />
          <input type="text" placeholder="Delivery area (e.g. Baneshwor)" value={custArea} onChange={e => setCustArea(e.target.value)} aria-label="Delivery area" style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid var(--line)', fontSize: 13.5 }} />
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <input type="text" placeholder="Coupon code" value={coupon} onChange={e => setCoupon(e.target.value)} aria-label="Coupon code" style={{ flex: 1, padding: '9px 12px', borderRadius: 10, border: '1px solid var(--line)', fontSize: 13.5 }} />
          <button type="button" className="btn alt sm" onClick={applyCoupon}>Apply Coupon</button>
        </div>
        <div className="cart-sub"><span>Subtotal ({totalUnits} units)</span><span>{rs(Math.max(0, subtotal - (couponInfo ? couponInfo.discount : 0)))}</span></div>
        <div className="cart-actions">
          {hasBlockingIssues ? <button type="button" className="btn" disabled>Resolve item notices to order</button> : <button type="button" className="btn btn-wa" onClick={handleWaOrder}><WhatsAppIcon size={22} /> Order on WhatsApp</button>}
          <a className="btn alt" href="#products">Continue shopping</a>
        </div>
        <p className="cart-note">Delivery charge confirmed on WhatsApp, or call <a href={`tel:+${settings.whatsapp_number}`}>{settings.whatsapp_display || '+977 980-1032139'}</a>.</p>
      </div></>}</div>
}

function Info({ page }) {
  const { settings } = useStorefront();
  const titles = {
    about: 'About Us',
    contact: 'Contact Us',
    terms: 'Terms & Conditions',
    privacy: 'Privacy Policy'
  };
  return <div className="wrap info-wrap"><h1 className="pt">{titles[page] || 'Information'}</h1>
    <div className="info-card">
      {page === 'about' && <>
        <p><strong>{settings.store_name || 'Annapurna Suppliers'}</strong> is a trusted Kathmandu Valley wholesale and retail shop offering fresh snacks, cold drinks, juices, biscuits, chocolates, groceries, and everyday household essentials at fair prices.</p>
        <p>Whether you are stocking your kitchen or ordering bulk cartons for your retail store, you can build your cart online and send your order straight to our WhatsApp counter for fast local delivery.</p>
      </>}
      {page === 'contact' && <>
        <p><strong>Store Address:</strong> {settings.store_name || 'Annapurna Suppliers'}, {settings.contact_address || 'Kathmandu Valley'}</p>
        <p><strong>Phone / WhatsApp:</strong> <a href={`tel:+${settings.whatsapp_number}`}>{settings.whatsapp_display || '+977 980-1032139'}</a></p>
        <p><strong>Email:</strong> {settings.contact_email || 'hello@annapurnasuppliers.example'}</p>
        <p><strong>Hours:</strong> {settings.opening_hours || 'Open daily, 7:00 AM – 8:00 PM'}</p>
        <div style={{ marginTop: 16 }}><a className="btn btn-wa" href={`https://wa.me/${settings.whatsapp_number}`} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={22} /> Message Us on WhatsApp</a></div>
      </>}
      {page === 'terms' && <>
        <p><strong>Last Updated:</strong> 2026. By accessing or placing an order through this website, you agree to the following Terms &amp; Conditions.</p>
        <h3>1. Copyright, Logo &amp; Design Ownership</h3>
        <p>All visual designs, website layouts, UI/UX architecture, custom components, animations, source code, and the official <strong>logo</strong> displayed on this website are the exclusive intellectual property and copyright of the <strong>creator and developers</strong>.</p>
        <p>Unauthorized copying, reproduction, redistribution, modification, or commercial use of the logo, site designs, or any UI components without prior written permission from the <strong>creator/developers</strong> is strictly prohibited and may result in legal action and copyright infringement proceedings.</p>
        <p><strong>Owner &amp; Third-Party Restriction:</strong> Even the store or business owner does not hold the right to reuse, sublicense, transfer, or grant permission to any third party for the logo, website designs, layout components, or codebase without explicit written authorization from the <strong>developers/creators</strong>.</p>
        <h3>2. User Conduct, Messaging &amp; Anti-Fraud Rules</h3>
        <p>Customers and visitors must use our website and WhatsApp ordering channels responsibly. Sending unnecessary, spam, repetitive, abusive, or automated messages is strictly prohibited.</p>
        <p>Submitting fraudulent orders, fake contact information, tampered prices, invalid coupon abuse, or attempting automated scraping or security probing is not allowed. We reserve the right to cancel suspicious orders, block offending phone numbers/IPs, and report fraudulent activity to relevant authorities.</p>
        <h3>3. Orders, Pricing &amp; Delivery</h3>
        <p>All product prices are listed in NPR and verified on our server at order submission. Delivery availability, dispatch timing, and applicable delivery charges across Kathmandu Valley are confirmed via WhatsApp.</p>
      </>}
      {page === 'privacy' && <>
        <p><strong>Last Updated:</strong> 2026. {settings.store_name || 'Annapurna Suppliers'} respects your privacy and collects only the details needed to fulfill your orders.</p>
        <h3>1. Information We Collect</h3>
        <p>When you place an order, we record the items selected along with any optional or provided contact details (name, phone number, delivery area/address, and order notes) to generate an order reference and coordinate delivery on WhatsApp.</p>
        <h3>2. How We Use Information</h3>
        <p>Your details are used strictly for order confirmation, customer support, and delivery coordination. We do not sell, rent, or trade customer phone numbers or order history to third parties.</p>
        <h3>3. Data Requests</h3>
        <p>To update or remove your contact details from our order records, please reach out via our <a href="#contact">Contact page</a>.</p>
      </>}
    </div>
  </div>;
}

/* Redesigned Footer with 5 columns, newsletter, payment chips, and legal row */
function Footer() {
  const { settings, categories } = useStorefront();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  const L = (t, h, ext) => <a href={h} key={t} {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{t}</a>;
  const subscribe = ev => {
    ev.preventDefault();
    if (!email.trim()) return;
    setEmail('');
    setStatus('Subscribed! Watch for weekly offers.');
    setTimeout(() => setStatus(''), 3500);
  };
  return <footer><div className="wrap"><div className="fg">
    <div className="f-brand"><Logo variant="dark" /><p>{settings.footer_description || 'Your one-stop shop for fresh snacks, cold drinks, groceries and daily essentials in Kathmandu Valley. Trusted by households and retailers.'}</p>
      <div className="f-socials" aria-label="Social links">
        <a href={`https://wa.me/${settings.whatsapp_number}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg></a>
        <a href="#contact" aria-label="Facebook"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" /></svg></a>
        <a href="#contact" aria-label="Instagram"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg></a>
      </div>
    </div>
    <div><h4>Quick Links</h4>{[L('Home', '#home'), L('About Us', '#about'), L('All Products', '#products'), L('Wishlist', '#wishlist'), L('Shopping Cart', '#cart'), L('Terms & Conditions', '#terms'), L('Privacy Policy', '#privacy'), L('Contact', '#contact')]}</div>
    <div><h4>Categories</h4>{categories.slice(0, 6).map(c => L(c[1], `#products-${c[0]}`))}</div>
    <div><h4>Contact &amp; Hours</h4><p>{settings.contact_address || 'Kathmandu Valley, Nepal'}</p><p><a href={`tel:+${settings.whatsapp_number}`}>{settings.whatsapp_display || '+977 980-1032139'}</a></p><p>{settings.contact_email || 'hello@annapurnasuppliers.example'}</p><p>{settings.opening_hours || 'Open daily: 7:00 AM – 8:00 PM'}</p></div>
    <div><h4>Newsletter</h4><p>Get weekly combo deals and fresh stock updates.</p><form className="f-inq" onSubmit={subscribe}><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Your email address" aria-label="Newsletter email" required /><button type="submit">Join</button></form>{status && <div className="f-status" role="status">{status}</div>}</div></div>
    <div className="f-pay" aria-label="Accepted payment methods"><span className="f-pay-label">We Accept:</span><span className="pay-chip">Cash on delivery</span></div>
    <div className="f-bottom"><span>© 2026 {settings.store_name || 'Annapurna Suppliers'}. All Rights Reserved.</span><div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}><ThemePills compact /><div className="f-legal"><a href="#privacy">Privacy Policy</a><a href="#terms">Terms &amp; Conditions</a></div></div></div></div></footer>
}

function Wishlist({ wish, ...pr }) {
  const { products } = useStorefront();
  const items = products.filter(p => wish.includes(p.id));
  return <div className="wrap"><div className="page-head"><h1 className="pt">Saved Wishlist</h1><span className="count-pill">{items.length} {items.length === 1 ? 'item' : 'items'}</span></div>
    {items.length ? <div className="grid grid-shop">{items.map(p => <Card key={p.id} p={p} wish={wish} {...pr} />)}</div> : <div className="empty"><p>No saved items yet. Tap the heart icon on any product to save it.</p><a className="btn" href="#products">Browse Products</a></div>}
  </div>;
}

function SearchBox({ hq, setHq, onSearch, onPick, className = '' }) {
  const { getItemQty, addItem, increment, decrement } = useCart();
  const { products } = useStorefront();
  const [open, setOpen] = useState(false);
  const q = hq.trim().toLowerCase();
  const matches = q ? products.filter(p => p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q)).slice(0, 6) : [];
  return <div className={'srch-wrap ' + className}>
    <form className="srch" onSubmit={e => { setOpen(false); onSearch(e); }} role="search">
      <input value={hq} onChange={e => { setHq(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 220)} placeholder="Search snacks, drinks, groceries..." aria-label="Search store" />
      <button type="submit" aria-label="Search"><SearchIcon /></button>
    </form>
    {open && matches.length > 0 && <div className="srch-drop" role="listbox" aria-label="Search suggestions">
      {matches.map(m => {
        const qty = getItemQty(m.id);
        const k = cartKey(m.id);
        return <div key={m.id} className="srch-item">
          <a href={'#product-' + m.id} className="srch-item-link" onMouseDown={e => { e.preventDefault(); setOpen(false); onPick(m); }}>
            <img src={m.img} alt={m.name} />
            <div className="srch-item-info"><strong>{m.name}</strong><span>{rs(m.price)}</span></div>
          </a>
          <div className="srch-item-act" onMouseDown={e => e.preventDefault()}>
            {qty > 0 ? (
              <div className="card-stepper">
                <button type="button" onClick={() => decrement(k)} aria-label={`Decrease quantity of ${m.name}`}><Minus size={12} /></button>
                <span>{qty}</span>
                <button type="button" onClick={() => increment(k)} aria-label={`Increase quantity of ${m.name}`}><Plus size={12} /></button>
              </div>
            ) : (
              <button type="button" className="btn sm dark" style={{ minHeight: 32, padding: '4px 12px', fontSize: 12 }} disabled={!m.stock} onClick={() => addItem(m, 1)}>{m.stock ? 'Add' : 'Sold out'}</button>
            )}
          </div>
        </div>;
      })}
    </div>}
  </div>;
}

function App() {
  if (typeof window !== 'undefined' && window.location.pathname === ADMIN_PATH) {
    return (
      <Suspense fallback={<div style={{ padding: 32, fontFamily: 'sans-serif' }}>Loading...</div>}>
        <LazyAdminApp />
      </Suspense>
    );
  }
  return <StorefrontApp />;
}

function StorefrontApp() {
  const { totalUnits, toast, restoreItems, clearToast, showToast, liveMsg, addItem, getItemQty, setQuantity, increment, decrement, removeItem, reconcileWithCatalog } = useCart();
  const { products, categories, settings, catLabel, loading: catalogLoading } = useStorefront();
  const [route, setRoute] = useState(location.hash.slice(1) || 'home');
  const [wish, setWish] = useState(() => load('ann-wish', []));
  const [f, setF] = useState({ q: '', cat: '', brand: '', max: 25000, sort: 'popular' });
  const [loading, setLoading] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [menu, setMenu] = useState(false), [cartOpen, setCartOpen] = useState(false), [qv, setQv] = useState(null), [qvQty, setQvQty] = useState(1);
  const [hq, setHq] = useState('');
  const openQv = p => { setQvQty(1); setQv(p); };
  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    const t = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => { const onS = () => { setScrolled(window.scrollY > 8); setShowTop(window.scrollY > 400); }; addEventListener('scroll', onS, { passive: true }); return () => removeEventListener('scroll', onS); }, []);
  useEffect(() => { const h = () => { setRoute(location.hash.slice(1) || 'home'); setMenu(false); setCartOpen(false); window.scrollTo(0, 0) }; addEventListener('hashchange', h); return () => removeEventListener('hashchange', h) }, []);
  useEffect(() => { const onKey = e => { if (e.key === 'Escape') { setMenu(false); setCartOpen(false); setQv(null); } }; addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey) }, []);
  useEffect(() => {
    if (!catalogLoading && products.length) reconcileWithCatalog(products);
  }, [catalogLoading, products, reconcileWithCatalog]);
  useEffect(() => {
    if (route.startsWith('products-')) { const k = route.slice(9); setF({ q: '', cat: categories.some(c => c[0] === k) ? k : '', brand: '', max: 25000, sort: k === 'new' ? 'newest' : 'popular' }) }
    else if (route === 'products') { setF(o => ({ ...o, cat: '', brand: '' })) }
    else if (route.startsWith('brand-')) { const b = BRANDS.find(x => x[0].toLowerCase().replace(/ /g, '-') === route.slice(6)); setF({ q: '', cat: '', brand: b ? b[0] : '', max: 25000, sort: 'popular' }) }
  }, [route, categories]);
  useEffect(() => {
    if (route.startsWith('product-')) return;
    const titles = {
      home: 'Annapurna Suppliers — Snacks, Drinks & Daily Essentials',
      products: 'All Products — Annapurna Suppliers',
      cart: 'Shopping Cart — Annapurna Suppliers',
      wishlist: 'Wishlist — Annapurna Suppliers',
      about: 'About Us — Annapurna Suppliers',
      contact: 'Contact — Annapurna Suppliers',
      privacy: 'Privacy Policy — Annapurna Suppliers',
      terms: 'Terms & Conditions — Annapurna Suppliers'
    };
    if (titles[route]) { document.title = titles[route]; return; }
    if (route.startsWith('products-')) {
      const slug = route.slice(9);
      document.title = `${catLabel(slug)} — Annapurna Suppliers`;
    } else {
      document.title = 'Annapurna Suppliers — Snacks, Drinks & Daily Essentials';
    }
  }, [route, catLabel]);
  useEffect(() => save('ann-wish', wish), [wish]);
  const toggleW = id => setWish(w => w.includes(id) ? w.filter(x => x !== id) : [...w, id]);
  const pageProps = { onView: openQv, onWish: toggleW, wish };
  const search = e => { e.preventDefault(); setF({ q: hq, cat: '', brand: '', max: 25000, sort: 'popular' }); go('products'); setMenu(false) };
  const pickSearch = m => { setHq(''); setMenu(false); go('product-' + m.id); };
  const navLinks = [
    ['All Products', 'products'],
    ...categories.slice(0, 7).map(c => [c[1], `products-${c[0]}`]),
    ['Contact', 'contact']
  ];
  const base = route.split('-')[0];
  let page;
  if (route === 'cart') page = <Cart />;
  else if (route === 'wishlist') page = <Wishlist {...pageProps} />;
  else if (route === 'about' || route === 'contact' || route === 'terms' || route === 'privacy') page = <Info page={route} />;
  else if (route.startsWith('product-')) page = <Detail p={products.find(x => x.id == route.slice(8))} onView={openQv} wish={wish} onWish={toggleW} onOpenCart={() => setCartOpen(true)} onSay={showToast} />;
  else if (base === 'products' || base === 'brand') page = <Products f={f} setF={setF} {...pageProps} />;
  else page = <Home {...pageProps} />;
  const qvCartQty = qv ? getItemQty(qv.id) : 0;
  const qvKey = qv ? cartKey(qv.id) : '';
  return <MotionConfig reducedMotion="user">
    <PageLoader show={loading} />
    <div className="skip-link" aria-live="polite" style={{ position: 'fixed', left: -9999 }}>{liveMsg}</div>
    <a className="skip-link" href="#main">Skip to main content</a>
    <div className="promo-topbar">
      <div className="wrap promo-topbar-inner">
        <span>{settings.announcement_text || 'Free delivery in Kathmandu Valley on orders above Rs. 2,000'}</span>
        <span className="promo-topbar-hours">{settings.opening_hours || 'Open daily: 7:00 AM – 8:00 PM'}</span>
      </div>
    </div>
    <header className={scrolled ? 'scrolled' : ''}>
      <div className="wrap top-bar">
        <button type="button" className="ib mob" onClick={() => setMenu(true)} aria-label="Open menu"><MenuIcon /></button>
        <Logo />
        <SearchBox hq={hq} setHq={setHq} onSearch={search} onPick={pickSearch} className="d" />
        <div className="hdr-right">
          <motion.a whileTap={{ scale: 0.97 }} href={`https://wa.me/${settings.whatsapp_number}?text=Hello%20Annapurna%20Suppliers%2C%20I%20would%20like%20to%20inquire%20about%20wholesale%20rates.`} target="_blank" rel="noopener noreferrer" className="btn sm wholesale-btn d">Wholesale</motion.a>
          <ThemeToggle />
          <a href="#wishlist" className="ib cart-btn" aria-label={`Wishlist (${wish.length} saved)`}><HeartIcon filled={wish.length > 0} />{wish.length > 0 && <span className="badge badge-wish">{wish.length}</span>}</a>
          <button type="button" onClick={() => setCartOpen(true)} className="ib cart-btn" aria-label={`Shopping cart (${totalUnits} items)`}><CartIcon size={22} />{totalUnits > 0 && <motion.span key={totalUnits} className="badge" initial={{ scale: 1.45 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 450, damping: 18 }}>{totalUnits}</motion.span>}</button>
        </div>
      </div>
      <div className="wrap mob-search">
        <SearchBox hq={hq} setHq={setHq} onSearch={search} onPick={pickSearch} />
      </div>
      <div className="subnav-wrap d">
        <div className="wrap subnav">
          <a href="#home" className={'all-brands-btn' + (route === 'home' ? ' active' : '')}>Home</a>
          <nav className="subnav-links" aria-label="Product categories">
            {navLinks.map(l => <a key={l[0]} href={'#' + l[1]} className={route === l[1] ? 'on' : ''}>{l[0]}</a>)}
          </nav>
        </div>
      </div>
    </header>
    {menu && <div className="scrim" onClick={() => setMenu(false)} aria-hidden="true" />}
    <nav className={'drawer' + (menu ? ' open' : '')} aria-label="Mobile navigation">
      <form className="srch" style={{ marginBottom: 14, maxWidth: 'none' }} onSubmit={search} role="search">
        <input value={hq} onChange={e => setHq(e.target.value)} placeholder="Search store" aria-label="Search store" />
        <button type="submit" aria-label="Search"><SearchIcon /></button>
      </form>
      <a href="#home" onClick={() => setMenu(false)}>Home</a>
      {navLinks.map(l => <a key={l[0]} href={'#' + l[1]} onClick={() => setMenu(false)}>{l[0]}</a>)}
      <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border)' }}><ThemePills compact /></div>
    </nav>
    <main id="main">
      {page}
    </main><Footer />
    <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    <AnimatePresence>
      {showTop && <motion.button type="button" className="back-top" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} whileTap={{ scale: 0.92 }} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top"><ArrowUp size={18} /></motion.button>}
    </AnimatePresence>
    {qv && <div className="modal" role="dialog" aria-modal="true" aria-label={qv.name} onClick={() => setQv(null)}><div className="mbox" onClick={e => e.stopPropagation()}>
      <div className="img"><img src={qv.img} alt={qv.name} /></div>
      <div className="mbox-body"><span className="card-cat">{catLabel(qv.cat)} · {qv.brand}</span><h2 style={{ margin: 0 }}>{qv.name}</h2>
        <div className="det-price"><span className="price">{rs(qv.price)}</span>{qv.old > qv.price && <span className="old">{rs(qv.old)}</span>}</div>
        <p className="mbox-desc">Fresh {qv.name.toLowerCase()} from {qv.brand}, ready for retail and bulk order.</p>
        <div style={{ margin: '10px 0 14px' }}>
          {qvCartQty > 0 ? (
            <Qty v={qvCartQty} min={1} max={Math.max(1, qv.stock)} label={qv.name} set={val => setQuantity(qvKey, val)} onDec={() => decrement(qvKey)} onInc={() => increment(qvKey)} />
          ) : (
            <Qty v={qvQty} min={1} max={Math.max(1, qv.stock)} label={qv.name} set={setQvQty} />
          )}
        </div>
        <div className="mbox-acts">
          {qvCartQty > 0 ? (
            <button type="button" className="btn alt" onClick={() => removeItem(qvKey)}>Remove</button>
          ) : (
            <button type="button" className="btn" disabled={!qv.stock} onClick={() => { addItem(qv, qvQty); setQv(null); }}>{qv.stock ? 'Add to cart' : 'Sold out'}</button>
          )}
          <a className="btn alt" href={'#product-' + qv.id} onClick={() => setQv(null)}>View full details</a>
          <button type="button" className="btn ghost" onClick={() => setQv(null)} aria-label="Close"><X size={18} /></button>
        </div></div></div></div>}
    <AnimatePresence>
      {toast && <motion.div className="toast" role="status" aria-live="polite" initial={{ opacity: 0, y: 16, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.95 }} transition={{ duration: 0.2 }}>
        <div className="toast-row">
          <span>{toast.text}</span>
          {toast.undoItems && <button type="button" className="toast-undo" onClick={() => restoreItems(toast.undoItems)}>Undo</button>}
          {toast.undoItems && <button type="button" style={{ background: 'none', border: 0, color: '#fff', padding: 0 }} onClick={clearToast} aria-label="Dismiss"><X size={14} /></button>}
        </div>
      </motion.div>}
    </AnimatePresence>
    <a href={`https://wa.me/${settings.whatsapp_number}`} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp" className="wa-float"><WhatsAppIcon size={46} /></a></MotionConfig>
}

export default App;
