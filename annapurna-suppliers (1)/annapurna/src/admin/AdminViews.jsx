import { useState, useEffect, useCallback } from 'react';
import {
  Download, Printer, MessageCircle, ShoppingBag, Users, TicketPercent,
  Sparkles, BarChart3, ShieldCheck, Plus, Trash2, ArrowLeft
} from 'lucide-react';
import { adminFetch } from './api.js';
import { ThemePills } from '../theme.jsx';
import { TotpSetupCard } from './AdminAuth.jsx';
import {
  rs, csvDownload, StatusBadge, PaginationBar, TableSkeleton, EmptyState, ConfirmDialog
} from './components/SharedUI.jsx';

export { DashboardView } from './views/DashboardView.jsx';
export { ProductsView } from './views/ProductsView.jsx';
export { CategoriesView, InventoryView, MediaView } from './views/InventoryMediaViews.jsx';

// ── Orders ──────────────────────────────────────────────────────────
export function OrdersView({ selectedId, setSelectedId, notify }) {
  const [orders, setOrders] = useState([]);
  const [detail, setDetail] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [nextStatus, setNextStatus] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [adminNote, setAdminNote] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (q.trim()) qs.set('q', q.trim());
    if (status) qs.set('status', status);
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    adminFetch(`/orders?${qs.toString()}`)
      .then(r => {
        setOrders(r.orders || []);
        setTotal(Number(r.total || 0));
        setTotalPages(Number(r.totalPages || 1));
      })
      .catch(e => notify(e.message))
      .finally(() => setLoading(false));
  }, [page, limit, q, status, from, to, notify]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!selectedId) { setDetail(null); return; }
    adminFetch(`/orders/${selectedId}`).then(d => {
      setDetail(d);
      setNextStatus(d.order.status);
      setAdminNote(d.order.admin_note || '');
      setCancelReason(d.order.cancel_reason || '');
    }).catch(e => notify(e.message));
  }, [selectedId, notify]);

  const saveStatus = async e => {
    e.preventDefault();
    try {
      await adminFetch(`/orders/${selectedId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus, cancel_reason: cancelReason, admin_note: adminNote }
      });
      notify('Order status updated');
      load();
      const refreshed = await adminFetch(`/orders/${selectedId}`);
      setDetail(refreshed);
    } catch (ex) {
      notify(ex.message);
    }
  };

  const exportCsv = async () => {
    try {
      const csv = await adminFetch('/orders/export');
      csvDownload('orders.csv', csv);
    } catch (ex) {
      notify(ex.message);
    }
  };

  if (detail) {
    const o = detail.order;
    const waText = encodeURIComponent(`Hello ${o.customer_name}, your Annapurna Suppliers order ${o.order_number} (${rs(o.total)}) is now ${o.status.replace(/_/g, ' ')}.`);
    return (
      <div className="adm-card">
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
          <button type="button" className="btn alt sm" onClick={() => setSelectedId(null)}><ArrowLeft size={14} /> Back to orders</button>
          <div style={{ display: 'flex', gap: 8 }}>
            <a className="btn btn-wa sm" href={`https://wa.me/${o.phone.replace(/[^0-9]/g, '')}?text=${waText}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> Message on WhatsApp</a>
            <button type="button" className="btn alt sm" onClick={() => window.print()}><Printer size={15} /> Print Invoice / Slip</button>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
          <h2 style={{ margin: 0, fontFamily: 'Sora, sans-serif' }}>Order {o.order_number}</h2>
          <StatusBadge status={o.status} />
        </div>
        <p style={{ margin: '0 0 16px', color: 'var(--text-muted)', fontSize: 13.5 }}>
          {o.customer_name} · {o.phone} · {o.area} {o.address ? `(${o.address})` : ''}
        </p>
        <div className="adm-table-wrap" style={{ marginBottom: 16 }}>
          <table className="adm-table">
            <thead><tr><th>Item</th><th>Unit Price</th><th>Qty</th><th>Line Total</th></tr></thead>
            <tbody>
              {detail.items.map(it => (
                <tr key={it.id}><td>{it.name_snapshot}</td><td>{rs(it.price_snapshot)}</td><td>{it.quantity}</td><td><strong>{rs(Number(it.price_snapshot) * it.quantity)}</strong></td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 18, fontSize: 14 }}>
          <span>Subtotal: <strong>{rs(o.subtotal)}</strong></span>
          <span>Discount: <strong>-{rs(o.discount)}</strong></span>
          <span>Delivery: <strong>{rs(o.delivery_fee)}</strong></span>
          <span>Grand Total: <strong style={{ color: 'var(--accent-text)' }}>{rs(o.total)}</strong></span>
        </div>
        <form className="no-print" onSubmit={saveStatus} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'end', borderTop: '1px solid var(--border)', paddingTop: 16 }}>
          <label className="adm-field">Status
            <select value={nextStatus} onChange={e => setNextStatus(e.target.value)}>
              {['new', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled', 'returned'].map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </select>
          </label>
          <label className="adm-field">Admin Note<input value={adminNote} onChange={e => setAdminNote(e.target.value)} /></label>
          {(nextStatus === 'cancelled' || nextStatus === 'returned') && (
            <label className="adm-field">Reason<input value={cancelReason} onChange={e => setCancelReason(e.target.value)} /></label>
          )}
          <button type="submit" className="btn sm">Update Status</button>
        </form>
        <h3 style={{ margin: '20px 0 8px', fontSize: 15 }}>Status History</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--text-muted)' }}>
          {detail.history.map(h => <div key={h.id}>{new Date(h.created_at).toLocaleString()} — <strong>{h.to_status}</strong> {h.admin_name ? `by ${h.admin_name}` : ''} {h.note ? `(${h.note})` : ''}</div>)}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Orders Management</h2>
          <p>Track WhatsApp and storefront orders, update fulfillment status, and print slips.</p>
        </div>
        <button type="button" className="btn alt sm" onClick={exportCsv}><Download size={15} /> Export CSV</button>
      </div>

      <div className="adm-filter-bar">
        <input className="adm-input" style={{ flex: '1 1 200px' }} placeholder="Search order #, customer, phone..." value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
        <select className="adm-select" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All Statuses</option>
          {['new', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled', 'returned'].map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
        </select>
        <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>From <input type="date" className="adm-input" value={from} onChange={e => { setFrom(e.target.value); setPage(1); }} /></label>
        <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>To <input type="date" className="adm-input" value={to} onChange={e => { setTo(e.target.value); setPage(1); }} /></label>
      </div>

      {loading ? <TableSkeleton rows={6} cols={7} /> : !orders.length ? (
        <div className="adm-card"><EmptyState icon={ShoppingBag} title="No orders found" subtitle="Orders placed from your storefront will appear here." /></div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Order #</th><th>Customer</th><th>Phone</th><th>Area</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {orders.map(o => (
                <tr key={o.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedId(o.id)}>
                  <td><strong>{o.order_number}</strong></td>
                  <td>{o.customer_name}</td>
                  <td>{o.phone}</td>
                  <td>{o.area}</td>
                  <td><strong>{rs(o.total)}</strong></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td style={{ color: 'var(--text-muted)' }}>{new Date(o.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginationBar page={page} totalPages={totalPages} total={total} limit={limit} label="orders" onPage={setPage} onLimit={n => { setLimit(n); setPage(1); }} />
    </>
  );
}

// ── Customers ───────────────────────────────────────────────────────
export function CustomersView({ notify, askReauth }) {
  const [customers, setCustomers] = useState([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (q.trim()) qs.set('q', q.trim());
    adminFetch(`/customers?${qs.toString()}`)
      .then(r => {
        setCustomers(r.customers || []);
        setTotal(Number(r.total || 0));
        setTotalPages(Number(r.totalPages || 1));
      })
      .catch(e => notify(e.message))
      .finally(() => setLoading(false));
  }, [page, limit, q, notify]);

  useEffect(() => { load(); }, [load]);

  const exportCsv = () => {
    askReauth('Confirm your password to export customer contact list:', async password => {
      const csv = await adminFetch('/customers/export', { method: 'POST', body: { password } });
      csvDownload('customers.csv', csv);
      notify('Customers exported');
    });
  };

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Customers</h2>
          <p>View customer order history, total spend, and wholesale accounts.</p>
        </div>
        <button type="button" className="btn alt sm" onClick={exportCsv}><Download size={15} /> Export CSV</button>
      </div>

      <div className="adm-filter-bar">
        <input className="adm-input" style={{ flex: '1 1 260px' }} placeholder="Search customer name, phone, or area..." value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
      </div>

      {loading ? <TableSkeleton rows={6} cols={6} /> : !customers.length ? (
        <div className="adm-card"><EmptyState icon={Users} title="No customers yet" subtitle="Customers are automatically added when orders are placed." /></div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Name</th><th>Phone</th><th>Address / Area</th><th>Orders</th><th>Total Spent</th><th>Type</th></tr></thead>
            <tbody>
              {customers.map(c => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>{c.phone}</td>
                  <td>{c.address || <span style={{ color: 'var(--text-muted)' }}>—</span>}</td>
                  <td>{c.order_count}</td>
                  <td><strong>{rs(c.total_spent)}</strong></td>
                  <td><StatusBadge status={c.is_wholesale ? 'info' : 'muted'} label={c.is_wholesale ? 'Wholesale' : 'Retail'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginationBar page={page} totalPages={totalPages} total={total} limit={limit} label="customers" onPage={setPage} onLimit={n => { setLimit(n); setPage(1); }} />
    </>
  );
}

// ── Coupons ─────────────────────────────────────────────────────────
export function CouponsView({ notify }) {
  const [coupons, setCoupons] = useState([]);
  const [form, setForm] = useState({ code: '', type: 'percent', value: 10, min_order: 0, usage_limit: '', ends_at: '' });
  const load = useCallback(() => {
    adminFetch('/coupons').then(r => setCoupons(r.coupons || [])).catch(e => notify(e.message));
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const add = async e => {
    e.preventDefault();
    try {
      await adminFetch('/coupons', {
        method: 'POST',
        body: {
          ...form,
          value: Number(form.value),
          min_order: Number(form.min_order) || 0,
          usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
          ends_at: form.ends_at || null
        }
      });
      setForm({ code: '', type: 'percent', value: 10, min_order: 0, usage_limit: '', ends_at: '' });
      notify('Coupon created');
      load();
    } catch (ex) { notify(ex.message); }
  };

  const toggle = async c => {
    await adminFetch(`/coupons/${c.id}`, { method: 'PUT', body: { is_active: !c.is_active } });
    load();
  };

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Coupons &amp; Discounts</h2>
          <p>Create promotional codes validated server-side during WhatsApp checkout.</p>
        </div>
      </div>

      <form className="adm-card" onSubmit={add}>
        <div className="adm-card-hdr"><h3>Create Coupon</h3></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'end' }}>
          <label className="adm-field">Code *<input required placeholder="SAVE10" value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} /></label>
          <label className="adm-field">Type<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}><option value="percent">Percent (%)</option><option value="fixed">Fixed (Rs.)</option></select></label>
          <label className="adm-field">Value *<input type="number" required value={form.value} onChange={e => setForm({ ...form, value: e.target.value })} /></label>
          <label className="adm-field">Min Order (Rs.)<input type="number" value={form.min_order} onChange={e => setForm({ ...form, min_order: e.target.value })} /></label>
          <label className="adm-field">Usage Limit<input type="number" placeholder="Unlimited" value={form.usage_limit} onChange={e => setForm({ ...form, usage_limit: e.target.value })} /></label>
          <label className="adm-field">Expires On<input type="date" value={form.ends_at} onChange={e => setForm({ ...form, ends_at: e.target.value })} /></label>
          <button type="submit" className="btn sm"><Plus size={15} /> Create</button>
        </div>
      </form>

      {!coupons.length ? (
        <div className="adm-card"><EmptyState icon={TicketPercent} title="No coupons created yet" subtitle="Create your first discount code above." /></div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Code</th><th>Discount</th><th>Min Order</th><th>Used</th><th>Expires</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {coupons.map(c => (
                <tr key={c.id}>
                  <td><strong>{c.code}</strong></td>
                  <td>{c.type === 'percent' ? `${c.value}%` : rs(c.value)}</td>
                  <td>{rs(c.min_order)}</td>
                  <td>{c.used_count}{c.usage_limit ? ` / ${c.usage_limit}` : ''}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{c.ends_at ? new Date(c.ends_at).toLocaleDateString() : 'Never'}</td>
                  <td><StatusBadge status={c.is_active ? 'active' : 'inactive'} label={c.is_active ? 'Active' : 'Inactive'} /></td>
                  <td><button type="button" className="btn alt sm" onClick={() => toggle(c)}>{c.is_active ? 'Disable' : 'Enable'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// ── Banners ─────────────────────────────────────────────────────────
export function BannersView({ notify }) {
  const [banners, setBanners] = useState([]);
  const [form, setForm] = useState({ title: '', subtitle: '', image: '', cta_text: 'Shop Now', cta_link: '#products', sort_order: 1 });
  const [confirmDel, setConfirmDel] = useState(null);

  const load = useCallback(() => {
    adminFetch('/banners').then(r => setBanners(r.banners || [])).catch(e => notify(e.message));
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const add = async e => {
    e.preventDefault();
    try {
      await adminFetch('/banners', { method: 'POST', body: { ...form, sort_order: Number(form.sort_order) || 1 } });
      setForm({ title: '', subtitle: '', image: '', cta_text: 'Shop Now', cta_link: '#products', sort_order: banners.length + 2 });
      notify('Banner added');
      load();
    } catch (ex) { notify(ex.message); }
  };

  const del = async () => {
    const id = confirmDel;
    setConfirmDel(null);
    if (!id) return;
    await adminFetch(`/banners/${id}`, { method: 'DELETE' });
    notify('Banner removed');
    load();
  };

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Hero Banners</h2>
          <p>Manage the homepage hero slides displayed on your live storefront.</p>
        </div>
      </div>

      <form className="adm-card" onSubmit={add}>
        <div className="adm-card-hdr"><h3>Add Hero Banner</h3></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, alignItems: 'end' }}>
          <label className="adm-field">Title *<input required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
          <label className="adm-field">Subtitle<input value={form.subtitle} onChange={e => setForm({ ...form, subtitle: e.target.value })} /></label>
          <label className="adm-field">Image URL *<input required placeholder="/Image/..." value={form.image} onChange={e => setForm({ ...form, image: e.target.value })} /></label>
          <label className="adm-field">CTA Text<input value={form.cta_text} onChange={e => setForm({ ...form, cta_text: e.target.value })} /></label>
          <label className="adm-field">CTA Link<input value={form.cta_link} onChange={e => setForm({ ...form, cta_link: e.target.value })} /></label>
          <button type="submit" className="btn sm"><Plus size={15} /> Add Banner</button>
        </div>
      </form>

      {!banners.length ? (
        <div className="adm-card"><EmptyState icon={Sparkles} title="No banners configured" subtitle="Add a hero banner above." /></div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Banner</th><th>CTA</th><th>Order</th><th style={{ textAlign: 'right' }}>Action</th></tr></thead>
            <tbody>
              {banners.map(b => (
                <tr key={b.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <img src={b.image} alt={b.title} style={{ width: 88, height: 48, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
                      <div><strong>{b.title}</strong><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{b.subtitle}</div></div>
                    </div>
                  </td>
                  <td><span className="adm-pill info">{b.cta_text} → {b.cta_link}</span></td>
                  <td>{b.sort_order}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button type="button" className="btn ghost sm" onClick={() => setConfirmDel(b.id)}><Trash2 size={14} color="var(--danger)" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog open={Boolean(confirmDel)} title="Remove Banner?" message="This will remove the banner from the storefront hero slider." confirmLabel="Remove" onConfirm={del} onCancel={() => setConfirmDel(null)} />
    </>
  );
}

// ── Reports ─────────────────────────────────────────────────────────
export function ReportsView({ notify }) {
  const [data, setData] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = useCallback(() => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    adminFetch(`/reports?${qs.toString()}`).then(setData).catch(e => notify(e.message));
  }, [from, to, notify]);

  useEffect(() => { load(); }, [load]);

  const exportCsv = () => {
    if (!data) return;
    const header = 'Date,Orders,Revenue\n';
    const rows = (data.byDay || []).map(r => `${r.day},${r.orders},${r.revenue}`).join('\n');
    csvDownload('sales-report.csv', header + rows);
  };

  const maxDayRev = Math.max(1, ...(data?.byDay || []).map(d => Number(d.revenue) || 0));

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Sales &amp; Catalog Reports</h2>
          <p>Analyze revenue trends, category performance, and slow-moving products.</p>
        </div>
        <button type="button" className="btn alt sm" onClick={exportCsv}><Download size={15} /> Export Sales CSV</button>
      </div>

      <div className="adm-filter-bar">
        <label style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>From <input type="date" className="adm-input" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>To <input type="date" className="adm-input" value={to} onChange={e => setTo(e.target.value)} /></label>
      </div>

      {data && (
        <>
          <div className="adm-card">
            <div className="adm-card-hdr"><h3>Sales by Date</h3></div>
            {!data.byDay?.length ? (
              <EmptyState icon={BarChart3} title="No sales data in selected range" subtitle="Completed and pending orders will chart here." />
            ) : (
              <div className="adm-chart-bars">
                {data.byDay.map(d => (
                  <div className="adm-bar-col" key={d.day} title={`${d.day}: ${rs(d.revenue)} (${d.orders} orders)`}>
                    <div className="adm-bar" style={{ height: `${Math.max(6, Math.round((Number(d.revenue) / maxDayRev) * 100))}%` }} />
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{String(d.day).slice(5)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="adm-grid-2">
            <div className="adm-card">
              <div className="adm-card-hdr"><h3>Sales by Category</h3></div>
              {!data.byCategory?.length ? <EmptyState title="No category sales yet" subtitle="" /> : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {data.byCategory.map(c => (
                    <div key={c.category} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, paddingBottom: 6, borderBottom: '1px solid var(--adm-border)' }}>
                      <span>{c.category}</span><strong>{c.units} units · {rs(c.revenue)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="adm-card">
              <div className="adm-card-hdr"><h3>Low-Performing Products (30d)</h3></div>
              {!data.lowPerforming?.length ? <EmptyState title="No data" subtitle="" /> : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {data.lowPerforming.map(p => (
                    <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, paddingBottom: 6, borderBottom: '1px solid var(--adm-border)' }}>
                      <span>{p.name}</span><span style={{ color: 'var(--text-muted)' }}>{p.units_30d} sold (stock: {p.stock})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

// ── Settings ────────────────────────────────────────────────────────
export function SettingsView({ notify, askReauth }) {
  const [settings, setSettings] = useState({});
  useEffect(() => { adminFetch('/settings').then(r => setSettings(r.settings || {})).catch(e => notify(e.message)); }, [notify]);
  const save = e => {
    e.preventDefault();
    askReauth('Confirm your password to save site settings:', async password => {
      await adminFetch('/settings', { method: 'PUT', body: { settings, password } });
      notify('Settings saved');
    });
  };
  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Storefront &amp; Site Settings</h2>
          <p>Control announcement bar, WhatsApp ordering number, delivery thresholds, and footer info.</p>
        </div>
      </div>

      <div className="adm-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <strong style={{ display: 'block', fontSize: 14 }}>Appearance / Color Theme</strong>
          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Applies across both the Admin Console and Storefront.</span>
        </div>
        <ThemePills />
      </div>

      <form className="adm-card" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="adm-form-section">
          <h4>Store Branding &amp; Announcements</h4>
          <div className="adm-grid-2">
            <label className="adm-field">Store Name<input value={settings.store_name || ''} onChange={e => setSettings({ ...settings, store_name: e.target.value })} /></label>
            <label className="adm-field">Top Announcement Bar<input value={settings.announcement_text || ''} onChange={e => setSettings({ ...settings, announcement_text: e.target.value })} /></label>
            <label className="adm-field">Opening Hours<input value={settings.opening_hours || ''} onChange={e => setSettings({ ...settings, opening_hours: e.target.value })} /></label>
            <label className="adm-field">Footer Description<input value={settings.footer_description || ''} onChange={e => setSettings({ ...settings, footer_description: e.target.value })} /></label>
          </div>
        </div>

        <div className="adm-form-section">
          <h4>WhatsApp, Contact &amp; Delivery</h4>
          <div className="adm-grid-2">
            <label className="adm-field">WhatsApp Number (digits only)<input value={settings.whatsapp_number || ''} onChange={e => setSettings({ ...settings, whatsapp_number: e.target.value })} /></label>
            <label className="adm-field">WhatsApp Display Phone<input value={settings.whatsapp_display || ''} onChange={e => setSettings({ ...settings, whatsapp_display: e.target.value })} /></label>
            <label className="adm-field">Contact Email<input value={settings.contact_email || ''} onChange={e => setSettings({ ...settings, contact_email: e.target.value })} /></label>
            <label className="adm-field">Store Address<input value={settings.contact_address || ''} onChange={e => setSettings({ ...settings, contact_address: e.target.value })} /></label>
            <label className="adm-field">Free Delivery Threshold (Rs.)<input type="number" value={settings.free_delivery_threshold || ''} onChange={e => setSettings({ ...settings, free_delivery_threshold: e.target.value })} /></label>
            <label className="adm-field">Order Number Prefix<input value={settings.order_prefix || ''} onChange={e => setSettings({ ...settings, order_prefix: e.target.value })} /></label>
          </div>
        </div>

        <button type="submit" className="btn sm" style={{ alignSelf: 'flex-start' }}>Save Settings</button>
      </form>
    </>
  );
}

// ── Security ────────────────────────────────────────────────────────
export function SecurityView({ admin, onTotpEnabled, notify, askReauth }) {
  const [data, setData] = useState({ admins: [], sessions: [] });
  const [logs, setLogs] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'staff' });
  const load = useCallback(() => {
    adminFetch('/admins').then(setData).catch(e => notify(e.message));
    adminFetch('/audit-logs').then(r => setLogs(r.logs || [])).catch(() => {});
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const addAdmin = async e => {
    e.preventDefault();
    try {
      await adminFetch('/admins', { method: 'POST', body: form });
      setForm({ name: '', email: '', password: '', role: 'staff' });
      notify('Admin created');
      load();
    } catch (ex) { notify(ex.message); }
  };

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Admins &amp; Security</h2>
          <p>Manage two-factor authentication, administrator accounts, roles, and audit logs.</p>
        </div>
      </div>

      {/* 2FA lives properly inside Security */}
      {admin && !admin.totpEnabled ? (
        <TotpSetupCard onDone={() => { onTotpEnabled && onTotpEnabled(); notify('2FA enabled on your account'); }} />
      ) : (
        <div className="adm-card" style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--success-bg)', borderColor: 'var(--success)' }}>
          <ShieldCheck size={20} color="var(--success)" />
          <div style={{ fontSize: 13.5, color: 'var(--success)' }}>
            <strong>Two-Factor Authentication (TOTP) is active</strong> on your account.
          </div>
        </div>
      )}

      <div className="adm-grid-2">
        <div className="adm-card">
          <div className="adm-card-hdr"><h3>Administrator Accounts</h3></div>
          {data.admins.map(a => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--adm-border)', fontSize: 13 }}>
              <div>
                <strong>{a.name}</strong> <StatusBadge status="info" label={a.role} />
                <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{a.email} · 2FA: {a.totp_enabled ? 'On' : 'Off'}</div>
              </div>
              <button type="button" className="btn alt sm" onClick={() => askReauth('Confirm password to toggle admin status:', async password => {
                await adminFetch(`/admins/${a.id}`, { method: 'PUT', body: { is_active: !a.is_active, password } });
                notify('Admin updated');
                load();
              })}>{a.is_active ? 'Disable' : 'Enable'}</button>
            </div>
          ))}
        </div>

        <form className="adm-card" onSubmit={addAdmin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="adm-card-hdr"><h3>Create Administrator</h3></div>
          <label className="adm-field">Name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
          <label className="adm-field">Email<input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
          <label className="adm-field">Temp Password (12+ chars)<input type="password" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label>
          <label className="adm-field">Role<select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}><option value="staff">Staff</option><option value="manager">Manager</option><option value="viewer">Viewer</option><option value="super_admin">Super Admin</option></select></label>
          <button type="submit" className="btn sm" style={{ alignSelf: 'flex-start' }}>Create Admin</button>
        </form>
      </div>

      <div className="adm-card">
        <div className="adm-card-hdr"><h3>Security Audit Log</h3></div>
        <div className="adm-table-wrap" style={{ border: 0, boxShadow: 'none' }}>
          <table className="adm-table">
            <thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Entity</th><th>IP</th></tr></thead>
            <tbody>{logs.slice(0, 40).map(l => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString()}</td><td>{l.admin_name || 'System'}</td><td><StatusBadge status="muted" label={l.action} /></td><td>{l.entity} {l.entity_id || ''}</td><td>{l.ip}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </>
  );
}
