import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'framer-motion';
import { rs, CATS, BRANDS, P, SLIDES, IMG, catName, load, save, go } from './data.js';

const GRID_VARIANTS = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05 } }
};

const CARD_VARIANTS = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: 'easeOut' } }
};

const FLOAT_ITEMS = [
  { icon: '🥤', top: '12%', left: '54%', size: 34, dur: 5.2, delay: 0, depth: 18, mob: false },
  { icon: '🍪', top: '68%', left: '50%', size: 30, dur: 6.1, delay: 0.6, depth: 14, mob: false },
  { icon: '🍫', top: '20%', left: '88%', size: 32, dur: 5.8, delay: 1.1, depth: 22, mob: false },
  { icon: '🧃', top: '72%', left: '85%', size: 32, dur: 6.6, delay: 0.4, depth: 16, mob: true },
  { icon: '🍟', top: '14%', left: '72%', size: 30, dur: 5.5, delay: 1.5, depth: 20, mob: true },
  { icon: '🥨', top: '46%', left: '92%', size: 28, dur: 6.4, delay: 0.9, depth: 12, mob: true }
];

function PageLoader({ show }) {
  return <AnimatePresence>
    {show && <motion.div className="page-loader" role="status" aria-label="Loading Annapurna Suppliers" initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}>
      <motion.img src="/Image/logo-transparent.png" alt="Annapurna Suppliers" className="page-loader-logo" animate={{ scale: [1, 1.07, 1], opacity: [0.9, 1, 0.9] }} transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }} />
      <span className="page-loader-name">ANNAPURNA SUPPLIERS</span>
    </motion.div>}
  </AnimatePresence>;
}

function RevealSection({ children, className = 's', ...rest }) {
  return <motion.section className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ duration: 0.45, ease: 'easeOut' }} {...rest}>{children}</motion.section>;
}

/* Brand logo with light (footer) and dark (header) variants */
function Logo({ variant = 'dark' }) {
  return <a href="#home" className={`logo logo-${variant}`} aria-label="Annapurna Suppliers home">
    <img src="/Image/logo-transparent.png" alt="Annapurna Suppliers logo" className="logo-mark" />
    <span className="logo-text">
      <strong>ANNAPURNA</strong>
      <strong>SUPPLIERS</strong>
    </span>
  </a>;
}

/* Consistent 1.75px stroke iconography */
function SearchIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg> }

function WhatsAppIcon({ size = 30 }) { return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#25d366" /><path d="M16 7.5a8.4 8.4 0 0 0-7.2 12.7L7.7 24l3.9-1a8.4 8.4 0 1 0 4.4-15.5zm4.6 11.7c-.2.6-1.1 1.1-1.6 1.2-.4.1-1 .1-1.6-.1a14 14 0 0 1-1.5-.5c-2.6-1.1-4.3-3.7-4.4-3.9-.1-.2-1.1-1.4-1.1-2.7s.7-1.9.9-2.2c.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.4.2.5.7 1.7.8 1.9.1.1.1.3 0 .5-.1.1-.1.3-.3.4l-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 1.9 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1.2-.2.7-.8.9-1.1.2-.3.4-.2.6-.1.3.1 1.6.8 1.9.9.3.1.5.2.5.3.1.2.1.8-.1 1.4z" fill="#fff" /></svg> }

function CartIcon({ size = 22 }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" /></svg> }

function HeartIcon({ filled }) { return <svg width="18" height="18" viewBox="0 0 24 24" fill={filled ? '#64141a' : 'none'} stroke={filled ? '#64141a' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg> }

function MenuIcon() { return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg> }

function CheckIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg> }

function TruckIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="1" y="3" width="15" height="13" /><polygon points="16 8 20 8 23 11 23 16 16 16 16 8" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg> }

function ShieldIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg> }

/* Reusable product card with discount/new badges, rating, wishlist toggle, and clickable card */
function Card({ p, onAdd, onWish, wish = [] }) {
  const wished = wish.includes(p.id);
  const disc = p.old > p.price ? Math.round(((p.old - p.price) / p.old) * 100) : 0;
  const rating = (4.5 + (p.pop % 5) * 0.1).toFixed(1);
  return <motion.article className="card" variants={CARD_VARIANTS} whileHover={{ y: -4 }} transition={{ duration: 0.2 }} onClick={() => go('product-' + p.id)}>
    {(disc > 0 || p.isNew === 1) && <div className="card-badges">
      {disc > 0 && <span className="off">-{disc}%</span>}
      {p.isNew === 1 && <span className="badge-new">New</span>}
    </div>}
    <motion.button type="button" className="wish" whileTap={{ scale: 0.85 }} animate={{ scale: wished ? [1, 1.28, 1] : 1 }} transition={{ duration: 0.25 }} onClick={e => { e.stopPropagation(); onWish(p.id); }} aria-label={wished ? `Remove ${p.name} from wishlist` : `Save ${p.name} to wishlist`} aria-pressed={wished}><HeartIcon filled={wished} /></motion.button>
    <a href={'#product-' + p.id} className="img" aria-label={p.name} onClick={e => e.stopPropagation()}><img src={p.img} alt={p.name} loading="lazy" /></a>
    <div className="b">
      <div className="card-rating" aria-label={`Rated ${rating} out of 5`}><span className="star" aria-hidden="true">★</span><span>{rating}</span></div>
      <h3><a href={'#product-' + p.id} onClick={e => e.stopPropagation()}>{p.name}</a></h3>
      <div className="card-price">
        <span className="price">{rs(p.price)}</span>
        {p.old > 0 && <span className="old">{rs(p.old)}</span>}
      </div>
      <div className="acts"><motion.button type="button" className="btn sm" whileTap={{ scale: 0.97 }} disabled={!p.stock} onClick={e => { e.stopPropagation(); onAdd(p.id); }}>{p.stock ? 'Add to cart' : 'Sold out'}</motion.button></div>
    </div>
  </motion.article>
}

/* Hero banner slider with floating food layer, desktop parallax, and slide-in transitions */
function Slider() {
  const [i, setI] = useState(0);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const reduceMotion = useReducedMotion();
  useEffect(() => { const t = setInterval(() => setI(x => (x + 1) % SLIDES.length), 5500); return () => clearInterval(t) }, [i]);
  const onMove = e => {
    if (reduceMotion || window.innerWidth <= 780) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setMouse({ x: nx, y: ny });
  };
  return <div className="slider" role="region" aria-label="Featured highlights" onMouseMove={onMove} onMouseLeave={() => setMouse({ x: 0, y: 0 })}>
    <div className="track" style={{ transform: `translateX(-${i * 100}%)` }}>
      {SLIDES.map((s, k) => {
        const active = k === i;
        return <div className="slide" key={k} style={{ background: s.right }}>
          <div className="slide-left" style={{ background: s.left }}>
            <div className="slide-pattern" aria-hidden="true" />
            <div className="slide-copy">
              <motion.h1 key={active ? `h-${i}` : `h-idle-${k}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.42, ease: 'easeOut' }}>{s.title}</motion.h1>
              <motion.p key={active ? `p-${i}` : `p-idle-${k}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.42, delay: 0.1, ease: 'easeOut' }}>{s.sub}</motion.p>
              <motion.a key={active ? `c-${i}` : `c-idle-${k}`} className="hero-cta" href={'#' + s.to} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.97 }} transition={{ duration: 0.35, delay: 0.18 }}>{s.cta}</motion.a>
            </div>
            <svg className="scallop" viewBox="0 0 24 400" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0,0 L12,0 Q24,10 12,20 Q24,30 12,40 Q24,50 12,60 Q24,70 12,80 Q24,90 12,100 Q24,110 12,120 Q24,130 12,140 Q24,150 12,160 Q24,170 12,180 Q24,190 12,200 Q24,210 12,220 Q24,230 12,240 Q24,250 12,260 Q24,270 12,280 Q24,290 12,300 Q24,310 12,320 Q24,330 12,340 Q24,350 12,360 Q24,370 12,380 Q24,390 12,400 L0,400 Z" fill={s.left} />
            </svg>
          </div>
          <div className="slide-right" style={{ background: s.right }}>
            <img src={s.img} alt="" className="slide-bg" aria-hidden="true" />
            <motion.img key={active ? `fg-${i}` : `fg-idle-${k}`} src={s.img} alt={s.title} className="slide-fg" initial={{ opacity: 0, x: 36 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }} />
          </div>
        </div>;
      })}
    </div>
    <div className="hero-float-layer" aria-hidden="true">
      {FLOAT_ITEMS.map((item, idx) => (
        <div key={idx} className={'hero-float-item' + (item.mob ? ' hide-mob' : '')} style={{ top: item.top, left: item.left, fontSize: item.size, transform: `translate3d(${mouse.x * item.depth}px, ${mouse.y * item.depth}px, 0)`, transition: 'transform 0.25s ease-out' }}>
          <motion.span style={{ display: 'inline-block' }} animate={reduceMotion ? undefined : { y: [-8, 8, -8], rotate: [-6, 6, -6] }} transition={{ duration: item.dur, delay: item.delay, repeat: Infinity, ease: 'easeInOut' }}>
            {item.icon}
          </motion.span>
        </div>
      ))}
    </div>
    <button type="button" className="arr" style={{ left: 14 }} onClick={() => setI((i + SLIDES.length - 1) % SLIDES.length)} aria-label="Previous slide">‹</button>
    <button type="button" className="arr" style={{ right: 14 }} onClick={() => setI((i + 1) % SLIDES.length)} aria-label="Next slide">›</button>
    <div className="dots">{SLIDES.map((_, k) => <button type="button" key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={'Slide ' + (k + 1)} />)}</div>
  </div>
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
        <img src="/Image/logo-transparent.png" alt="Annapurna Suppliers" className="promo-tpl-logo" />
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
      <img src="/Image/supplies-cut.png" alt="Snacks, drinks and everyday groceries" className="promo-tpl-supplies" loading="lazy" />
      <img src="/Image/delivery-cut.png" alt="Annapurna Suppliers delivery" className="promo-tpl-girl" loading="lazy" />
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

/* Combo Offer Banner with live countdown timer */
function ComboBanner() {
  const [secLeft, setSecLeft] = useState(5 * 3600 + 42 * 60 + 18);
  useEffect(() => {
    const t = setInterval(() => setSecLeft(s => (s > 0 ? s - 1 : 5 * 3600 + 42 * 60 + 18)), 1000);
    return () => clearInterval(t);
  }, []);
  const h = String(Math.floor(secLeft / 3600)).padStart(2, '0');
  const m = String(Math.floor((secLeft % 3600) / 60)).padStart(2, '0');
  const s = String(secLeft % 60).padStart(2, '0');
  return <RevealSection aria-label="Weekend combo offer">
    <div className="combo-banner">
      <div className="combo-copy">
        <span className="combo-tag">Limited Time Combo</span>
        <h2>Weekend Snack &amp; Drink Bundle — Save up to 15%</h2>
        <p>Mix your favorite chips, cold drinks, and biscuits for family nights or store restocks across Kathmandu Valley.</p>
      </div>
      <div className="combo-right">
        <div className="countdown" aria-label="Offer countdown timer">
          <div className="cd-box"><strong>{h}</strong><small>Hrs</small></div>
          <div className="cd-box"><strong>{m}</strong><small>Min</small></div>
          <div className="cd-box"><strong>{s}</strong><small>Sec</small></div>
        </div>
        <motion.a href="#products" className="btn btn-marigold" whileTap={{ scale: 0.97 }}>Shop Combo Deals →</motion.a>
      </div>
    </div>
  </RevealSection>;
}

/* Customer reviews section */
function ReviewsSection() {
  const reviews = [
    { name: 'Suman Shrestha', loc: 'Patan, Lalitpur', text: 'Ordered 4 cartons of cold drinks and snacks on WhatsApp. Delivered to our shop within two hours at great wholesale rates.' },
    { name: 'Priya Adhikari', loc: 'Baneshwor, Kathmandu', text: 'Super easy to build our weekly grocery cart and send it on WhatsApp. Everything arrives fresh and well packed.' },
    { name: 'Bikash Tamang', loc: 'Bouddha, Kathmandu', text: 'Honest pricing and reliable stock for our mini-mart. Annapurna Suppliers is our go-to distributor in the valley.' }
  ];
  return <RevealSection aria-label="Customer reviews">
    <div className="hd"><h2>What Our Customers Say</h2></div>
    <div className="reviews-grid">
      {reviews.map(r => <article className="review-card" key={r.name}>
        <div className="review-stars" aria-label="5 out of 5 stars">★★★★★</div>
        <p>“{r.text}”</p>
        <div className="review-author"><strong>{r.name}</strong><span>{r.loc}</span></div>
      </article>)}
    </div>
  </RevealSection>;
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

/* Hook: show poster image only on mobile or when Data Saver is enabled */
function usePosterOnly() {
  const [posterOnly, setPosterOnly] = useState(() => {
    const saveData = typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData;
    const isMob = typeof window !== 'undefined' && window.innerWidth <= 768;
    return Boolean(saveData || isMob);
  });
  useEffect(() => {
    const check = () => {
      const saveData = navigator.connection && navigator.connection.saveData;
      setPosterOnly(Boolean(saveData || window.innerWidth <= 768));
    };
    addEventListener('resize', check);
    return () => removeEventListener('resize', check);
  }, []);
  return posterOnly;
}

/* Video 1: Rounded featured video section right after TrustStrip */
function FeatureVideoSection() {
  const wrapRef = useRef(null);
  const vidRef = useRef(null);
  const [near, setNear] = useState(false);
  const posterOnly = usePosterOnly();

  useEffect(() => {
    if (posterOnly || !wrapRef.current) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNear(true);
      const v = vidRef.current;
      if (!v) return;
      if (entry.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { rootMargin: '150px', threshold: 0.15 });
    io.observe(wrapRef.current);
    return () => io.disconnect();
  }, [posterOnly]);

  return <RevealSection aria-label="Featured store showcase">
    <div className="video-feature" ref={wrapRef}>
      {posterOnly ? (
        <img src="/Image/annapurna-banner.jpg" alt="Annapurna Suppliers fresh snacks and drinks" className="video-feature-media" loading="lazy" />
      ) : (
        <video ref={vidRef} className="video-feature-media" src={near ? '/videos/ad-1.mp4' : undefined} poster="/Image/annapurna-banner.jpg" muted loop playsInline preload="metadata" />
      )}
      <div className="video-feature-overlay" aria-hidden="true" />
      <div className="video-feature-content">
        <h2>Fresh Stock, Delivered Across Kathmandu</h2>
        <p>From crispy snacks to chilled beverages, order in seconds and get doorstep delivery straight from our counter.</p>
        <motion.a href="#products" className="btn btn-marigold" whileTap={{ scale: 0.97 }}>Explore Store →</motion.a>
      </div>
    </div>
  </RevealSection>;
}

/* Video 2: Watch how we deliver section with click-to-play overlay */
function DeliveryVideoSection() {
  const wrapRef = useRef(null);
  const vidRef = useRef(null);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);
  const posterOnly = usePosterOnly();

  useEffect(() => {
    if (posterOnly || !wrapRef.current) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNear(true);
      else if (vidRef.current && !vidRef.current.paused) {
        vidRef.current.pause();
        setPlaying(false);
      }
    }, { rootMargin: '150px', threshold: 0.1 });
    io.observe(wrapRef.current);
    return () => io.disconnect();
  }, [posterOnly]);

  const startVideo = () => {
    setNear(true);
    setPlaying(true);
    setTimeout(() => { if (vidRef.current) vidRef.current.play().catch(() => {}); }, 50);
  };

  return <RevealSection aria-label="Watch how we deliver">
    <div className="delivery-grid" ref={wrapRef}>
      <div className="delivery-copy">
        <h2>Watch How We Deliver</h2>
        <p>Every order is hand-checked for freshness, packed securely for Kathmandu Valley roads, and dispatched straight to your home or retail shop.</p>
        <ul className="delivery-points">
          <li>✓ Same-day dispatch inside Ring Road</li>
          <li>✓ Care-packed snacks, bottles &amp; groceries</li>
          <li>✓ Instant WhatsApp confirmation</li>
        </ul>
      </div>
      <div className="delivery-player">
        {posterOnly ? (
          <img src="/Image/0ecd0786e139032ab1002d7e4dfda72a.jpg" alt="Annapurna Suppliers delivery" loading="lazy" />
        ) : (
          <>
            <video ref={vidRef} src={near ? '/videos/ad-2.mp4' : undefined} poster="/Image/0ecd0786e139032ab1002d7e4dfda72a.jpg" muted loop playsInline preload="metadata" controls={playing} />
            {!playing && <button type="button" className="play-overlay" onClick={startVideo} aria-label="Play delivery video">
              <span className="play-circle" aria-hidden="true">▶</span>
              <strong>Watch Delivery Story</strong>
            </button>}
          </>
        )}
      </div>
    </div>
  </RevealSection>;
}

function Home(pr) {
  const trend = [...P].sort((a, b) => b.pop - a.pop).slice(0, 12);
  const snacks = P.filter(p => p.cat === 'snacks' || p.cat === 'biscuits' || p.cat === 'chocolates').slice(0, 6);
  const drinks = P.filter(p => p.cat === 'cold-drinks' || p.cat === 'juices' || p.cat === 'dairy').slice(0, 6);
  return <><section className="hero-full"><Slider /></section><div className="wrap"><TrustStrip /><FeatureVideoSection /></div>
    <div className="wrap"><RevealSection className="s cats-full"><div className="hd"><h2>Shop by Category</h2></div><div className="cats">{CATS.map(c => <motion.a key={c[0]} className="cat" href={'#products-' + c[0]} whileHover={{ y: -4, scale: 1.04 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 360, damping: 20 }}><span className="cat-ring"><img src={c[2]} alt={c[1]} loading="lazy" /></span><span>{c[1]}</span></motion.a>)}</div></RevealSection></div>
    <div className="wrap">
      <RevealSection><div className="hd"><h2>Trending Products</h2><a href="#products">View All Products →</a></div><motion.div className="grid" variants={GRID_VARIANTS} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.08 }}>{trend.map(p => <Card key={p.id} p={p} {...pr} />)}</motion.div></RevealSection>
      <ComboBanner />
      <RevealSection><PromoSlider /></RevealSection>
      <RevealSection><div className="hd"><h2>Snacks &amp; Treats</h2><a href="#products-snacks">View All Snacks →</a></div><motion.div className="grid" variants={GRID_VARIANTS} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.08 }}>{snacks.map(p => <Card key={p.id} p={p} {...pr} />)}</motion.div></RevealSection>
      <RevealSection><div className="hd"><h2>Cold Drinks &amp; Beverages</h2><a href="#products-cold-drinks">View All Cold Drinks →</a></div><motion.div className="grid" variants={GRID_VARIANTS} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.08 }}>{drinks.map(p => <Card key={p.id} p={p} {...pr} />)}</motion.div></RevealSection>
      <DeliveryVideoSection />
      <ReviewsSection />
      <BulkCta />
    </div></>
}

function Products({ f, setF, ...pr }) {
  const list = useMemo(() => {
    let l = P.filter(p => (!f.cat || p.cat === f.cat) && (!f.brand || p.brand === f.brand) && p.price <= f.max && p.name.toLowerCase().includes(f.q.toLowerCase()));
    const s = { popular: (a, b) => b.pop - a.pop, 'price-asc': (a, b) => a.price - b.price, 'price-desc': (a, b) => b.price - a.price, newest: (a, b) => b.isNew - a.isNew || b.id - a.id }[f.sort]; return l.sort(s)
  }, [f]);
  const u = (k, v) => setF({ ...f, [k]: v });
  return <div className="wrap"><div className="page-head"><h1 className="pt">{f.brand ? f.brand : f.cat ? catName(f.cat) : 'All Products'}</h1><span className="count-pill">{list.length} {list.length === 1 ? 'item' : 'items'}</span></div>
    <div className="shop"><aside className="filters" aria-label="Product filters">
      <label>Search<input type="text" value={f.q} onChange={e => u('q', e.target.value)} placeholder="Search products" /></label>
      <label>Category<select value={f.cat} onChange={e => u('cat', e.target.value)}><option value="">All Categories</option>{CATS.map(c => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></label>
      <label>Brand<select value={f.brand} onChange={e => u('brand', e.target.value)}><option value="">All Brands</option>{BRANDS.map(b => <option key={b[0]}>{b[0]}</option>)}</select></label>
      <label>Max price: {rs(f.max)}<input type="range" min="30" max="1050" step="10" value={f.max} onChange={e => u('max', +e.target.value)} /></label>
      <label>Sort by<select value={f.sort} onChange={e => u('sort', e.target.value)}><option value="popular">Popularity</option><option value="newest">Newest arrivals</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></label>
      <button type="button" className="btn alt sm" onClick={() => setF({ q: '', cat: '', brand: '', max: 1050, sort: 'popular' })}>Reset filters</button></aside>
      <div>{list.length ? <div className="grid grid-shop">{list.map(p => <Card key={p.id} p={p} {...pr} />)}</div> : <div className="empty">No products match your filters.</div>}</div></div></div>
}

function Qty({ v, set, min = 1 }) { return <div className="qty"><button type="button" onClick={() => set(Math.max(min, v - 1))} aria-label="Decrease quantity">−</button><span aria-live="polite">{v}</span><button type="button" onClick={() => set(v + 1)} aria-label="Increase quantity">+</button></div> }

function Detail({ p, onAdd, onView, wish, onWish }) {
  const [q, setQ] = useState(1);
  if (!p) return <div className="wrap empty">Product not found. <a href="#products" style={{ color: 'var(--brand)', fontWeight: 600 }}>Back to products</a></div>;
  const rel = P.filter(x => x.cat === p.cat && x.id !== p.id).slice(0, 4);
  const stockTone = p.stock ? (p.stock < 25 ? 'low' : 'in') : 'out';
  return <div className="wrap"><div className="det"><div className="img det-img"><img src={p.img} alt={p.name} /></div>
    <div className="det-body"><p className="det-meta">{catName(p.cat)} · {p.brand}</p><h1 className="det-title">{p.name}</h1>
      <div className="det-price"><span className="price">{rs(p.price)}</span></div>
      <p className="det-desc">Quality {p.name.toLowerCase()} from {p.brand}. Available for single-unit retail and bulk store supply from Annapurna Suppliers, Kathmandu Valley.</p>
      <span className={`stock-pill ${stockTone}`}>{p.stock ? (p.stock < 25 ? `Only ${p.stock} left` : 'In stock') : 'Out of stock'}</span>
      <div className="det-actions"><Qty v={q} set={setQ} /><button type="button" className="btn" disabled={!p.stock} onClick={() => onAdd(p.id, q)}>Add to Cart</button><button type="button" className="btn alt" style={{ gap: 8 }} onClick={() => onWish(p.id)}><HeartIcon filled={wish.includes(p.id)} />{wish.includes(p.id) ? 'Saved' : 'Wishlist'}</button></div></div></div>
    {rel.length > 0 && <section className="s"><div className="hd"><h2>Related Products</h2></div><div className="grid">{rel.map(r => <Card key={r.id} p={r} onAdd={onAdd} onView={onView} wish={wish} onWish={onWish} />)}</div></section>}</div>
}

function Cart({ cart, setQty, remove }) {
  const items = Object.keys(cart).map(id => ({ p: P.find(x => x.id == id), n: cart[id] })).filter(x => x.p);
  const total = items.reduce((s, x) => s + x.p.price * x.n, 0);
  const waText = encodeURIComponent(
    'Hello Annapurna Suppliers, I would like to place an order:\n\n' +
    items.map(({ p, n }) => `- ${p.name} x ${n} (${rs(p.price * n)})`).join('\n') +
    `\n\nSubtotal: ${rs(total)}`
  );
  const waUrl = `https://wa.me/9779801032139?text=${waText}`;
  return <div className="wrap cart-wrap"><h1 className="pt">Shopping Cart</h1>
    {!items.length ? <div className="empty"><div style={{ color: 'var(--muted)' }}><CartIcon size={56} /></div><p>Your cart is empty.</p><a className="btn" href="#products">Start Shopping</a></div> : <>
      <div className="cart-list">{items.map(({ p, n }) => <div className="row" key={p.id}><div className="img"><img src={p.img} alt={p.name} /></div><div><a href={'#product-' + p.id} className="row-title">{p.name}</a><div className="price">{rs(p.price)}</div><button type="button" className="row-remove" onClick={() => remove(p.id)}>Remove</button></div><Qty v={n} min={0} set={v => v < 1 ? remove(p.id) : setQty(p.id, v)} /></div>)}</div>
      <div className="cart-summary">
        <div className="cart-sub"><span>Subtotal</span><span>{rs(total)}</span></div>
        <div className="cart-actions">
          <a className="btn btn-wa" href={waUrl} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={22} /> Order on WhatsApp</a>
          <a className="btn alt" href="#products">Add More Products</a>
          <button type="button" className="btn danger-outline" onClick={() => items.forEach(({ p }) => remove(p.id))}>Clear Cart</button>
        </div>
        <p className="cart-note">Send your itemized order directly on WhatsApp, or call <a href="tel:+9779801032139">+977 980-1032139</a>.</p>
      </div></>}</div>
}

function Info({ page }) {
  return <div className="wrap info-wrap"><h1 className="pt">{page === 'about' ? 'About Us' : 'Contact Us'}</h1>
    <div className="info-card">
      {page === 'about' ? <>
        <p><strong>Annapurna Suppliers</strong> is a trusted Kathmandu Valley wholesale and retail shop offering fresh snacks, cold drinks, juices, biscuits, chocolates, groceries, and everyday household essentials at fair prices.</p>
        <p>Whether you are stocking your kitchen or ordering bulk cartons for your retail store, you can build your cart online and send your order straight to our WhatsApp counter for fast local delivery.</p>
      </> : <>
        <p><strong>Store Address:</strong> Annapurna Suppliers, Kathmandu Valley</p>
        <p><strong>Phone / WhatsApp:</strong> <a href="tel:+9779801032139">+977 980-1032139</a></p>
        <p><strong>Email:</strong> hello@annapurnasuppliers.example</p>
        <p><strong>Hours:</strong> Open daily, 7:00 AM – 8:00 PM</p>
        <div style={{ marginTop: 16 }}><a className="btn btn-wa" href="https://wa.me/9779801032139" target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={22} /> Message Us on WhatsApp</a></div>
      </>}
    </div>
  </div>;
}

/* Redesigned Footer with 5 columns, newsletter, payment chips, and legal row */
function Footer() {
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
    <div className="f-brand"><Logo variant="dark" /><p>Your one-stop shop for fresh snacks, cold drinks, groceries and daily essentials in Kathmandu Valley. Trusted by households and retailers.</p>
      <div className="f-socials" aria-label="Social links">
        <a href="https://wa.me/9779801032139" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg></a>
        <a href="#contact" aria-label="Facebook"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" /></svg></a>
        <a href="#contact" aria-label="Instagram"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg></a>
      </div>
    </div>
    <div><h4>Quick Links</h4>{[L('Home', '#home'), L('About Us', '#about'), L('All Products', '#products'), L('Wishlist', '#wishlist'), L('Shopping Cart', '#cart'), L('Contact', '#contact')]}</div>
    <div><h4>Categories</h4>{[L('Snacks', '#products-snacks'), L('Cold Drinks', '#products-cold-drinks'), L('Juices & Beverages', '#products-juices'), L('Chocolates', '#products-chocolates'), L('Grocery', '#products-grocery')]}</div>
    <div><h4>Contact &amp; Hours</h4><p>Kathmandu Valley, Nepal</p><p><a href="tel:+9779801032139">+977 980-1032139</a></p><p>hello@annapurnasuppliers.example</p><p>Open daily: 7:00 AM – 8:00 PM</p></div>
    <div><h4>Newsletter</h4><p>Get weekly combo deals and fresh stock updates.</p><form className="f-inq" onSubmit={subscribe}><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Your email address" aria-label="Newsletter email" required /><button type="submit">Join</button></form>{status && <div className="f-status" role="status">{status}</div>}</div></div>
    <div className="f-pay" aria-label="Accepted payment methods"><span className="f-pay-label">We Accept:</span><span className="pay-chip">Cash on delivery</span><span className="pay-chip">eSewa</span><span className="pay-chip">Khalti</span></div>
    <div className="f-bottom"><span>© 2026 Annapurna Suppliers. All Rights Reserved.</span><div className="f-legal"><a href="#about">Privacy Policy</a><a href="#about">Terms of Service</a></div></div></div></footer>
}

function Wishlist({ wish, ...pr }) {
  const items = P.filter(p => wish.includes(p.id));
  return <div className="wrap"><div className="page-head"><h1 className="pt">Saved Wishlist</h1><span className="count-pill">{items.length} {items.length === 1 ? 'item' : 'items'}</span></div>
    {items.length ? <div className="grid grid-shop">{items.map(p => <Card key={p.id} p={p} wish={wish} {...pr} />)}</div> : <div className="empty"><p>No saved items yet. Tap the heart icon on any product to save it.</p><a className="btn" href="#products">Browse Products</a></div>}
  </div>;
}

function App() {
  const [route, setRoute] = useState(location.hash.slice(1) || 'home');
  const [cart, setCart] = useState(() => load('ann-cart', {}));
  const [wish, setWish] = useState(() => load('ann-wish', []));
  const [f, setF] = useState({ q: '', cat: '', brand: '', max: 1050, sort: 'popular' });
  const [loading, setLoading] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false), [qv, setQv] = useState(null), [toast, setToast] = useState('');
  const [hq, setHq] = useState('');
  useEffect(() => { const t = setTimeout(() => setLoading(false), 850); return () => clearTimeout(t); }, []);
  useEffect(() => { const onS = () => setScrolled(window.scrollY > 8); addEventListener('scroll', onS, { passive: true }); return () => removeEventListener('scroll', onS); }, []);
  useEffect(() => { const h = () => { setRoute(location.hash.slice(1) || 'home'); setMenu(false); window.scrollTo(0, 0) }; addEventListener('hashchange', h); return () => removeEventListener('hashchange', h) }, []);
  useEffect(() => { const onKey = e => { if (e.key === 'Escape') { setMenu(false); setQv(null); } }; addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey) }, []);
  useEffect(() => {
    if (route.startsWith('products-')) { const k = route.slice(9); setF({ q: '', cat: CATS.some(c => c[0] === k) ? k : '', brand: '', max: 1050, sort: k === 'new' ? 'newest' : 'popular' }) }
    else if (route === 'products') { setF(o => ({ ...o, cat: '', brand: '' })) }
    else if (route.startsWith('brand-')) { const b = BRANDS.find(x => x[0].toLowerCase().replace(/ /g, '-') === route.slice(6)); setF({ q: '', cat: '', brand: b ? b[0] : '', max: 1050, sort: 'popular' }) }
  }, [route]);
  useEffect(() => save('ann-cart', cart), [cart]); useEffect(() => save('ann-wish', wish), [wish]);
  const say = t => { setToast(t); setTimeout(() => setToast(''), 1600) };
  const add = (id, n = 1) => { setCart(c => ({ ...c, [id]: (c[id] || 0) + n })); say('added to cart') };
  const setQty = (id, v) => setCart(c => ({ ...c, [id]: v }));
  const remove = id => setCart(c => { const d = { ...c }; delete d[id]; return d });
  const toggleW = id => setWish(w => w.includes(id) ? w.filter(x => x !== id) : [...w, id]);
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const pageProps = { onAdd: add, onView: setQv, onWish: toggleW, wish };
  const search = e => { e.preventDefault(); setF({ q: hq, cat: '', brand: '', max: 1050, sort: 'popular' }); go('products'); setMenu(false) };
  const navLinks = [
    ['All Products', 'products'],
    ['Snacks', 'products-snacks'],
    ['Cold Drinks', 'products-cold-drinks'],
    ['Juices', 'products-juices'],
    ['Biscuits', 'products-biscuits'],
    ['Chocolates', 'products-chocolates'],
    ['Instant Foods', 'products-instant'],
    ['Grocery', 'products-grocery'],
    ['Contact', 'contact']
  ];
  const base = route.split('-')[0];
  let page;
  if (route === 'cart') page = <Cart cart={cart} setQty={setQty} remove={remove} />;
  else if (route === 'wishlist') page = <Wishlist {...pageProps} />;
  else if (route === 'about' || route === 'contact') page = <Info page={route} />;
  else if (route.startsWith('product-')) page = <Detail p={P.find(x => x.id == route.slice(8))} onAdd={add} onView={setQv} wish={wish} onWish={toggleW} />;
  else if (base === 'products' || base === 'brand') page = <Products f={f} setF={setF} {...pageProps} />;
  else page = <Home {...pageProps} />;
  return <MotionConfig reducedMotion="user">
    <PageLoader show={loading} />
    <a className="skip-link" href="#main">Skip to main content</a>
    <div className="promo-topbar">
      <div className="wrap promo-topbar-inner">
        <span>Free delivery in Kathmandu Valley on orders above Rs. 2,000</span>
        <span className="promo-topbar-hours">Open daily: 7:00 AM – 8:00 PM</span>
      </div>
    </div>
    <header className={scrolled ? 'scrolled' : ''}>
      <div className="wrap top-bar">
        <button type="button" className="ib mob" onClick={() => setMenu(true)} aria-label="Open menu"><MenuIcon /></button>
        <Logo />
        <form className="srch d" onSubmit={search} role="search">
          <input value={hq} onChange={e => setHq(e.target.value)} placeholder="Search snacks, drinks, groceries..." aria-label="Search store" />
          <button type="submit" aria-label="Search"><SearchIcon /></button>
        </form>
        <div className="hdr-right">
          <motion.a whileTap={{ scale: 0.97 }} href="https://wa.me/9779801032139?text=Hello%20Annapurna%20Suppliers%2C%20I%20would%20like%20to%20inquire%20about%20wholesale%20rates." target="_blank" rel="noopener noreferrer" className="btn sm wholesale-btn d">Wholesale</motion.a>
          <a href="#wishlist" className="ib cart-btn" aria-label={`Wishlist (${wish.length} saved)`}><HeartIcon filled={wish.length > 0} />{wish.length > 0 && <span className="badge badge-wish">{wish.length}</span>}</a>
          <a href="#cart" className="ib cart-btn" aria-label={`Shopping cart (${count} items)`}><CartIcon size={22} />{count > 0 && <motion.span key={count} className="badge" initial={{ scale: 1.45 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 450, damping: 18 }}>{count}</motion.span>}</a>
        </div>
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
    </nav>
    <main id="main">
      <AnimatePresence mode="wait">
        <motion.div key={route} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {page}
        </motion.div>
      </AnimatePresence>
    </main><Footer />
    {qv && <div className="modal" role="dialog" aria-modal="true" aria-label={qv.name} onClick={() => setQv(null)}><div className="mbox" onClick={e => e.stopPropagation()}>
      <div className="img"><img src={qv.img} alt={qv.name} /></div>
      <div className="mbox-body"><span className="card-cat">{catName(qv.cat)} · {qv.brand}</span><h2 style={{ margin: 0 }}>{qv.name}</h2>
        <div className="det-price"><span className="price">{rs(qv.price)}</span></div>
        <p className="mbox-desc">Fresh {qv.name.toLowerCase()} from {qv.brand}, ready for retail and bulk order.</p>
        <div className="mbox-acts"><button type="button" className="btn" disabled={!qv.stock} onClick={() => { add(qv.id); setQv(null) }}>{qv.stock ? 'Add to Cart' : 'Sold out'}</button><a className="btn alt" href={'#product-' + qv.id} onClick={() => setQv(null)}>Details</a><button type="button" className="btn alt" onClick={() => setQv(null)}>Close</button></div></div></div></div>}
    <AnimatePresence>
      {toast && <motion.div className="toast" role="status" aria-live="polite" initial={{ opacity: 0, y: 16, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.95 }} transition={{ duration: 0.2 }}>{toast}</motion.div>}
    </AnimatePresence>
    <a href="https://wa.me/9779801032139" target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp" className="wa-float"><WhatsAppIcon size={46} /></a></MotionConfig>
}

export default App;
