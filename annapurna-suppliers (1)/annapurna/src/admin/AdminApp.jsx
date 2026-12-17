import { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard, ShoppingBag, Package, FolderTree, Warehouse, Users,
  TicketPercent, Image, BarChart3, Settings, Shield, Bell, LogOut, Menu, X,
  PanelLeftClose, PanelLeftOpen, Search, ShieldAlert, Sparkles
} from 'lucide-react';
import './admin.css';
import { adminFetch, ADMIN_API_PREFIX } from './api.js';
import { ThemeToggle } from '../theme.jsx';
import { AdminGate, AdminLogin } from './AdminAuth.jsx';
import {
  DashboardView, OrdersView, ProductsView, CategoriesView, InventoryView,
  CustomersView, CouponsView, BannersView, MediaView, ReportsView, SettingsView, SecurityView
} from './AdminViews.jsx';

function playOrderBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore audio block
  }
}

const NAV_GROUPS = [
  { label: 'Overview', items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    label: 'Catalog',
    items: [
      { id: 'products', label: 'Products', icon: Package },
      { id: 'categories', label: 'Categories', icon: FolderTree },
      { id: 'inventory', label: 'Inventory', icon: Warehouse },
      { id: 'media', label: 'Media Library', icon: Image }
    ]
  },
  {
    label: 'Sales',
    items: [
      { id: 'orders', label: 'Orders', icon: ShoppingBag },
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'coupons', label: 'Coupons', icon: TicketPercent },
      { id: 'reports', label: 'Reports', icon: BarChart3 }
    ]
  },
  {
    label: 'Storefront',
    items: [{ id: 'banners', label: 'Hero Banners', icon: Sparkles }]
  },
  {
    label: 'System',
    items: [
      { id: 'settings', label: 'Settings', icon: Settings },
      { id: 'security', label: 'Admins & Security', icon: Shield }
    ]
  }
];

const TAB_LABELS = {
  dashboard: ['Overview', 'Dashboard'],
  products: ['Catalog', 'Products'],
  categories: ['Catalog', 'Categories'],
  inventory: ['Catalog', 'Inventory'],
  media: ['Catalog', 'Media Library'],
  orders: ['Sales', 'Orders'],
  customers: ['Sales', 'Customers'],
  coupons: ['Sales', 'Coupons'],
  reports: ['Sales', 'Reports'],
  banners: ['Storefront', 'Hero Banners'],
  settings: ['System', 'Settings'],
  security: ['System', 'Admins & Security']
};

export default function AdminApp() {
  const [gateChecked, setGateChecked] = useState(false);
  const [gateRequired, setGateRequired] = useState(false);
  const [admin, setAdmin] = useState(null);
  const [tab, setTab] = useState('dashboard');
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [globalQuery, setGlobalQuery] = useState('');
  const [productLaunchAction, setProductLaunchAction] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobNav, setMobNav] = useState(false);
  const [newOrderCount, setNewOrderCount] = useState(0);
  const [toast, setToast] = useState('');
  const [reauth, setReauth] = useState(null);
  const [reauthPass, setReauthPass] = useState('');

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const notify = useCallback(msg => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const gate = await adminFetch('/gate/status');
      if (gate.required && !gate.unlocked) {
        setGateRequired(true);
        setGateChecked(true);
        return;
      }
      setGateRequired(false);
      const me = await adminFetch('/me');
      setAdmin(me.admin);
    } catch {
      setAdmin(null);
    } finally {
      setGateChecked(true);
    }
  }, []);

  useEffect(() => { checkAuth(); }, [checkAuth]);

  useEffect(() => {
    if (!admin) return;
    const es = new EventSource(`${ADMIN_API_PREFIX}/events`, { withCredentials: true });
    es.addEventListener('new_order', ev => {
      try {
        const d = JSON.parse(ev.data);
        setNewOrderCount(c => c + 1);
        playOrderBeep();
        notify(`New order ${d.orderNumber} from ${d.customerName}`);
      } catch {
        // ignore
      }
    });
    return () => es.close();
  }, [admin, notify]);

  const askReauth = useCallback((prompt, onConfirm) => {
    setReauthPass('');
    setReauth({ prompt, onConfirm });
  }, []);

  const submitReauth = async e => {
    e.preventDefault();
    if (!reauth) return;
    try {
      await reauth.onConfirm(reauthPass);
      setReauth(null);
    } catch (ex) {
      notify(ex.message);
    }
  };

  if (!gateChecked) return <div className="adm-auth-wrap"><div className="adm-auth-card">Loading admin console...</div></div>;
  if (gateRequired) return <AdminGate onUnlocked={checkAuth} />;
  if (!admin) return <AdminLogin onSuccess={a => setAdmin(a)} />;

  const logout = async () => {
    await adminFetch('/logout', { method: 'POST', body: {} }).catch(() => {});
    setAdmin(null);
  };

  const logoutAll = async () => {
    await adminFetch('/logout-all', { method: 'POST', body: {} }).catch(() => {});
    setAdmin(null);
  };

  const navigate = (nextTab, opts = {}) => {
    setTab(nextTab);
    setMobNav(false);
    if (nextTab === 'orders') setNewOrderCount(0);
    if (opts.openAddProduct) setProductLaunchAction({ type: 'new', ts: Date.now() });
    if (opts.search !== undefined) setGlobalQuery(opts.search);
    if (opts.orderId) setSelectedOrderId(opts.orderId);
  };

  const handleGlobalSearch = e => {
    e.preventDefault();
    if (!globalQuery.trim()) return;
    setTab('products');
  };

  const [groupLabel, pageLabel] = TAB_LABELS[tab] || ['Admin', tab];
  const initials = (admin.name || 'A').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="adm-root">
      {mobNav && <div className="scrim" onClick={() => setMobNav(false)} aria-hidden="true" />}

      <aside className={`adm-sidebar ${collapsed ? 'collapsed' : ''} ${mobNav ? 'mob-open' : ''}`} aria-label="Admin navigation">
        <div className="adm-brand">
          <div className="adm-brand-logo">
            <span className="adm-logo-pill">
              <img src="/Image/logo-transparent.png" alt="Annapurna Suppliers" />
            </span>
            {!collapsed && (
              <div>
                <strong>Annapurna</strong>
                <small>Admin Console</small>
              </div>
            )}
          </div>
          <button type="button" className="adm-collapse-btn" onClick={() => setCollapsed(c => !c)} aria-label="Toggle sidebar">
            {collapsed ? <PanelLeftOpen size={15} strokeWidth={1.8} /> : <PanelLeftClose size={15} strokeWidth={1.8} />}
          </button>
        </div>

        {NAV_GROUPS.map(g => (
          <div className="adm-nav-group" key={g.label}>
            {!collapsed && <div className="adm-nav-label">{g.label}</div>}
            {g.items.map(it => {
              const Icon = it.icon;
              return (
                <button
                  type="button"
                  key={it.id}
                  className={`adm-nav-item ${tab === it.id ? 'on' : ''}`}
                  onClick={() => navigate(it.id)}
                  title={collapsed ? it.label : undefined}
                >
                  <Icon size={17} strokeWidth={1.8} />
                  {!collapsed && <span>{it.label}</span>}
                  {!collapsed && it.id === 'orders' && newOrderCount > 0 && (
                    <span className="adm-nav-badge">{newOrderCount}</span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </aside>

      <div className="adm-main">
        <header className="adm-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
            <button type="button" className="btn ghost sm mob" onClick={() => setMobNav(v => !v)} aria-label="Toggle menu">
              <Menu size={18} />
            </button>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
              {groupLabel} / <strong style={{ color: 'var(--text)' }}>{pageLabel}</strong>
            </div>
            <form className="adm-topbar-search" onSubmit={handleGlobalSearch} role="search">
              <Search size={15} color="var(--text-muted)" />
              <input
                type="search"
                value={globalQuery}
                onChange={e => setGlobalQuery(e.target.value)}
                placeholder="Search products, SKU, brand..."
                aria-label="Global product search"
              />
            </form>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ThemeToggle />
            <button type="button" className="ib" onClick={() => navigate('orders')} aria-label="Order notifications" title="Recent Orders">
              <Bell size={18} strokeWidth={1.8} />
              {newOrderCount > 0 && <span className="badge">{newOrderCount}</span>}
            </button>
            <div className="adm-user-pill">
              <span className="adm-avatar">{initials}</span>
              <span>{admin.name}</span>
              <span className="adm-pill muted" style={{ fontSize: 10.5, padding: '2px 7px' }}>{admin.role}</span>
            </div>
            <button type="button" className="btn alt sm" onClick={logoutAll} title="Log out of all devices">Logout All</button>
            <button type="button" className="btn ghost sm" onClick={logout} aria-label="Log out" title="Sign out">
              <LogOut size={16} strokeWidth={1.8} />
            </button>
          </div>
        </header>

        <main className="adm-content">
          {!admin.totpEnabled && tab === 'dashboard' && (
            <div className="adm-card" style={{ borderColor: 'var(--warning)', background: 'var(--warning-bg)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: '12px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, color: 'var(--warning)' }}>
                <ShieldAlert size={18} color="var(--warning)" />
                <span><strong>Two-Factor Authentication (2FA)</strong> is not enabled yet on your account.</span>
              </div>
              <button type="button" className="btn sm" onClick={() => navigate('security')}>Configure 2FA in Security</button>
            </div>
          )}

          {tab === 'dashboard' && <DashboardView onNavigate={navigate} onOpenOrder={id => navigate('orders', { orderId: id })} />}
          {tab === 'orders' && <OrdersView selectedId={selectedOrderId} setSelectedId={setSelectedOrderId} notify={notify} />}
          {tab === 'products' && <ProductsView notify={notify} askReauth={askReauth} initialQuery={globalQuery} launchAction={productLaunchAction} />}
          {tab === 'categories' && <CategoriesView notify={notify} />}
          {tab === 'inventory' && <InventoryView notify={notify} />}
          {tab === 'customers' && <CustomersView notify={notify} askReauth={askReauth} />}
          {tab === 'coupons' && <CouponsView notify={notify} />}
          {tab === 'banners' && <BannersView notify={notify} />}
          {tab === 'media' && <MediaView notify={notify} />}
          {tab === 'reports' && <ReportsView notify={notify} />}
          {tab === 'settings' && <SettingsView notify={notify} askReauth={askReauth} />}
          {tab === 'security' && <SecurityView admin={admin} onTotpEnabled={() => setAdmin({ ...admin, totpEnabled: true })} notify={notify} askReauth={askReauth} />}
        </main>
      </div>

      {reauth && (
        <div className="modal" role="dialog" aria-modal="true" onClick={() => setReauth(null)}>
          <form className="adm-auth-card" onClick={e => e.stopPropagation()} onSubmit={submitReauth}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Password Required</h2>
              <button type="button" className="btn ghost sm" onClick={() => setReauth(null)}><X size={16} /></button>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>{reauth.prompt}</p>
            <label className="adm-field">
              Current Password
              <input type="password" value={reauthPass} onChange={e => setReauthPass(e.target.value)} required autoFocus />
            </label>
            <button type="submit" className="btn sm">Confirm</button>
          </form>
        </div>
      )}

      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
    </div>
  );
}
