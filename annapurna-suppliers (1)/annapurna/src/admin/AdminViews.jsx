import { useState, useEffect, useCallback } from 'react';
import {
  Plus, Trash2, Printer, Download, RefreshCw, Upload, Copy, RotateCcw,
  AlertTriangle, MessageCircle, Edit2, Check, X
} from 'lucide-react';
import { adminFetch } from './api.js';
import { rs } from '../data.js';

function downloadCsv(text, filename) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function SalesChart({ data }) {
  if (!data || !data.length) return <div style={{ padding: 24, color: '#6A6A70', fontSize: 13.5 }}>No sales recorded in the last 14 days yet.</div>;
  const max = Math.max(1, ...data.map(d => Number(d.revenue)));
  const w = 640;
  const h = 160;
  const pts = data.map((d, idx) => {
    const x = data.length === 1 ? w / 2 : (idx / (data.length - 1)) * (w - 32) + 16;
    const y = h - 22 - (Number(d.revenue) / max) * (h - 40);
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 180, display: 'block' }} aria-label="14 day sales chart">
      <polyline fill="none" stroke="#E11D2E" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={pts} />
      {data.map((d, idx) => {
        const x = data.length === 1 ? w / 2 : (idx / (data.length - 1)) * (w - 32) + 16;
        const y = h - 22 - (Number(d.revenue) / max) * (h - 40);
        return <circle key={d.day} cx={x} cy={y} r="3.5" fill="#0B0B0C"><title>{`${d.day}: ${rs(Number(d.revenue))} (${d.orders} orders)`}</title></circle>;
      })}
    </svg>
  );
}

export function DashboardView({ onOpenOrder }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    adminFetch('/dashboard').then(setData).catch(e => setErr(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (err) return <div className="adm-card" style={{ color: '#E11D2E' }}>{err}</div>;
  if (!data) return <div className="adm-card">Loading dashboard...</div>;

  return (
    <>
      <div className="adm-kpis">
        <div className="adm-kpi"><small>Today</small><strong>{rs(Number(data.kpiToday?.revenue || 0))}</strong><div style={{ fontSize: 12, color: '#6A6A70' }}>{data.kpiToday?.orders || 0} orders</div></div>
        <div className="adm-kpi"><small>Last 7 Days</small><strong>{rs(Number(data.kpi7d?.revenue || 0))}</strong><div style={{ fontSize: 12, color: '#6A6A70' }}>{data.kpi7d?.orders || 0} orders</div></div>
        <div className="adm-kpi"><small>Last 30 Days</small><strong>{rs(Number(data.kpi30d?.revenue || 0))}</strong><div style={{ fontSize: 12, color: '#6A6A70' }}>{data.kpi30d?.orders || 0} orders</div></div>
        <div className="adm-kpi"><small>Avg Order Value</small><strong>{rs(Math.round(Number(data.kpi30d?.aov || 0)))}</strong><div style={{ fontSize: 12, color: '#6A6A70' }}>New: {data.customerSplit.newCustomers} · Repeat: {data.customerSplit.repeatCustomers}</div></div>
      </div>

      <div className="adm-grid-2">
        <div className="adm-card">
          <h3 style={{ margin: '0 0 10px' }}>14-Day Sales</h3>
          <SalesChart data={data.dailySales} />
        </div>
        <div className="adm-card">
          <h3 style={{ margin: '0 0 10px' }}>Orders by Status</h3>
          {!data.statusCounts.length ? <p style={{ color: '#6A6A70', fontSize: 13.5 }}>No orders yet.</p> : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {data.statusCounts.map(s => <span key={s.status} className="adm-pill">{s.status}: {s.cnt}</span>)}
            </div>
          )}
          <h3 style={{ margin: '18px 0 8px' }}>Top 5 Selling Products</h3>
          {!data.topProducts.length ? <p style={{ color: '#6A6A70', fontSize: 13.5 }}>No product sales yet.</p> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5 }}>
              {data.topProducts.map(tp => <div key={tp.product_id} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{tp.name}</span><strong>{tp.units} units</strong></div>)}
            </div>
          )}
        </div>
      </div>

      <div className="adm-grid-2">
        <div className="adm-card">
          <h3 style={{ margin: '0 0 10px' }}>Low &amp; Out-of-Stock Alerts</h3>
          {!data.lowStock.length ? <p style={{ color: '#6A6A70', fontSize: 13.5 }}>All active products are well stocked.</p> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
              {data.lowStock.map(p => (
                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{p.name}</span>
                  <span className={`adm-pill ${p.stock <= 0 ? 'red' : ''}`}>{p.stock <= 0 ? 'Out of stock' : `${p.stock} left`}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="adm-card">
          <h3 style={{ margin: '0 0 10px' }}>Recent Orders</h3>
          {!data.recentOrders.length ? <p style={{ color: '#6A6A70', fontSize: 13.5 }}>No orders placed yet.</p> : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>
                  {data.recentOrders.map(o => (
                    <tr key={o.id} style={{ cursor: 'pointer' }} onClick={() => onOpenOrder(o.id)}>
                      <td><strong>{o.order_number}</strong></td>
                      <td>{o.customer_name}</td>
                      <td>{rs(Number(o.total))}</td>
                      <td><span className="adm-pill">{o.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export function OrdersView({ selectedId, setSelectedId, notify }) {
  const [orders, setOrders] = useState([]);
  const [detail, setDetail] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [nextStatus, setNextStatus] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [adminNote, setAdminNote] = useState('');

  const load = useCallback(() => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    adminFetch(`/orders?${qs.toString()}`).then(r => setOrders(r.orders || [])).catch(e => notify(e.message));
  }, [q, status, notify]);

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
      notify('Order updated');
      load();
      const refreshed = await adminFetch(`/orders/${selectedId}`);
      setDetail(refreshed);
    } catch (ex) {
      notify(ex.message);
    }
  };

  const exportCsv = async () => {
    const csv = await adminFetch('/orders/export');
    downloadCsv(csv, 'orders.csv');
  };

  if (detail) {
    const o = detail.order;
    const waText = encodeURIComponent(`Hello ${o.customer_name}, your Annapurna Suppliers order ${o.order_number} (${rs(Number(o.total))}) is now ${o.status.replace(/_/g, ' ')}.`);
    return (
      <div className="adm-card">
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
          <button type="button" className="btn alt sm" onClick={() => setSelectedId(null)}>Back to orders</button>
          <div style={{ display: 'flex', gap: 8 }}>
            <a className="btn btn-wa sm" href={`https://wa.me/${o.phone.replace(/[^0-9]/g, '')}?text=${waText}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> Message on WhatsApp</a>
            <button type="button" className="btn alt sm" onClick={() => window.print()}><Printer size={15} /> Print Invoice / Slip</button>
          </div>
        </div>
        <h2 style={{ margin: '0 0 6px' }}>Order {o.order_number}</h2>
        <p style={{ margin: '0 0 16px', color: '#6A6A70', fontSize: 13.5 }}>
          {o.customer_name} · {o.phone} · {o.area} {o.address ? `(${o.address})` : ''}
        </p>
        <div className="adm-table-wrap" style={{ marginBottom: 16 }}>
          <table className="adm-table">
            <thead><tr><th>Item</th><th>Unit Price</th><th>Qty</th><th>Line Total</th></tr></thead>
            <tbody>
              {detail.items.map(it => (
                <tr key={it.id}><td>{it.name_snapshot}</td><td>{rs(Number(it.price_snapshot))}</td><td>{it.quantity}</td><td>{rs(Number(it.price_snapshot) * it.quantity)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 18, fontSize: 14 }}>
          <span>Subtotal: <strong>{rs(Number(o.subtotal))}</strong></span>
          <span>Discount: <strong>-{rs(Number(o.discount))}</strong></span>
          <span>Delivery: <strong>{rs(Number(o.delivery_fee))}</strong></span>
          <span>Grand Total: <strong>{rs(Number(o.total))}</strong></span>
        </div>
        <form className="no-print" onSubmit={saveStatus} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'end', borderTop: '1px solid #E8E6E1', paddingTop: 16 }}>
          <label className="adm-field">Status
            <select value={nextStatus} onChange={e => setNextStatus(e.target.value)}>
              {['new', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled', 'returned'].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="adm-field">Admin Note<input value={adminNote} onChange={e => setAdminNote(e.target.value)} /></label>
          {(nextStatus === 'cancelled' || nextStatus === 'returned') && (
            <label className="adm-field">Reason<input value={cancelReason} onChange={e => setCancelReason(e.target.value)} /></label>
          )}
          <button type="submit" className="btn sm">Update Status</button>
        </form>
        <h3 style={{ margin: '20px 0 8px' }}>Status History</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
          {detail.history.map(h => <div key={h.id}>{new Date(h.created_at).toLocaleString()} — <strong>{h.to_status}</strong> {h.admin_name ? `by ${h.admin_name}` : ''} {h.note ? `(${h.note})` : ''}</div>)}
        </div>
      </div>
    );
  }

  return (
    <div className="adm-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input placeholder="Search order #, name, phone" value={q} onChange={e => setQ(e.target.value)} style={{ padding: '8px 12px', border: '1px solid #E8E6E1', borderRadius: 10 }} />
          <select value={status} onChange={e => setStatus(e.target.value)} style={{ padding: '8px 12px', border: '1px solid #E8E6E1', borderRadius: 10 }}>
            <option value="">All Statuses</option>
            {['new', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled', 'returned'].map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <button type="button" className="btn alt sm" onClick={exportCsv}><Download size={15} /> Export CSV</button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Order #</th><th>Customer</th><th>Phone</th><th>Area</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            {!orders.length ? <tr><td colSpan="7" style={{ textAlign: 'center', color: '#6A6A70', padding: 24 }}>No orders found.</td></tr> : orders.map(o => (
              <tr key={o.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedId(o.id)}>
                <td><strong>{o.order_number}</strong></td>
                <td>{o.customer_name}</td>
                <td>{o.phone}</td>
                <td>{o.area}</td>
                <td>{rs(Number(o.total))}</td>
                <td><span className="adm-pill">{o.status}</span></td>
                <td>{new Date(o.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ProductsView({ notify, askReauth }) {
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState([]);
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => {
    adminFetch(`/products?q=${encodeURIComponent(q)}`).then(r => setProducts(r.products || [])).catch(e => notify(e.message));
    adminFetch('/categories').then(r => setCats(r.categories || [])).catch(() => {});
  }, [q, notify]);

  useEffect(() => { load(); }, [load]);

  const openNew = () => setEditing({
    sku: `AS-${Date.now().toString().slice(-4)}`, name: '', category_id: cats[0]?.id || 1, brand: '', description: '',
    price: 0, old_price: '', stock: 0, low_stock_threshold: 15, unit: '', is_active: true, is_featured: false, is_trending: false,
    images: [{ url: '/Image/image.png', alt: '' }]
  });

  const openEdit = async id => {
    const d = await adminFetch(`/products/${id}`);
    setEditing({ ...d.product, is_active: Boolean(d.product.is_active), is_featured: Boolean(d.product.is_featured), is_trending: Boolean(d.product.is_trending), images: d.images.length ? d.images : [{ url: '/Image/image.png', alt: '' }] });
  };

  const saveProduct = async e => {
    e.preventDefault();
    try {
      const payload = {
        sku: editing.sku,
        name: editing.name,
        category_id: Number(editing.category_id),
        brand: editing.brand || '',
        description: editing.description || '',
        price: Number(editing.price),
        old_price: editing.old_price ? Number(editing.old_price) : null,
        stock: Number(editing.stock),
        low_stock_threshold: Number(editing.low_stock_threshold || 15),
        unit: editing.unit || '',
        is_active: Boolean(editing.is_active),
        is_featured: Boolean(editing.is_featured),
        is_trending: Boolean(editing.is_trending),
        images: editing.images.filter(im => im.url.trim())
      };
      if (editing.id) await adminFetch(`/products/${editing.id}`, { method: 'PUT', body: payload });
      else await adminFetch('/products', { method: 'POST', body: payload });
      setEditing(null);
      notify('Product saved');
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  const deleteProd = id => {
    askReauth('Confirm your password to delete this product:', async password => {
      await adminFetch(`/products/${id}`, { method: 'DELETE', body: { password } });
      notify('Product moved to trash');
      load();
    });
  };

  const bulkAction = async action => {
    if (!selected.length) return;
    if (action === 'delete') {
      askReauth(`Confirm your password to delete ${selected.length} products:`, async password => {
        await adminFetch('/products/bulk', { method: 'POST', body: { action, ids: selected, password } });
        setSelected([]);
        notify('Products deleted');
        load();
      });
      return;
    }
    await adminFetch('/products/bulk', { method: 'POST', body: { action, ids: selected } });
    setSelected([]);
    notify('Bulk update applied');
    load();
  };

  if (editing) {
    return (
      <form className="adm-card" onSubmit={saveProduct} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>{editing.id ? 'Edit Product' : 'New Product'}</h2>
          <button type="button" className="btn alt sm" onClick={() => setEditing(null)}>Cancel</button>
        </div>
        <div className="adm-grid-2">
          <label className="adm-field">Name<input required value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} /></label>
          <label className="adm-field">SKU<input required value={editing.sku} onChange={e => setEditing({ ...editing, sku: e.target.value })} /></label>
          <label className="adm-field">Category
            <select value={editing.category_id} onChange={e => setEditing({ ...editing, category_id: e.target.value })}>
              {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="adm-field">Brand<input value={editing.brand || ''} onChange={e => setEditing({ ...editing, brand: e.target.value })} /></label>
          <label className="adm-field">Price (Rs.)<input type="number" required value={editing.price} onChange={e => setEditing({ ...editing, price: e.target.value })} /></label>
          <label className="adm-field">Old Price (Rs.)<input type="number" value={editing.old_price || ''} onChange={e => setEditing({ ...editing, old_price: e.target.value })} /></label>
          <label className="adm-field">Stock<input type="number" required value={editing.stock} onChange={e => setEditing({ ...editing, stock: e.target.value })} /></label>
          <label className="adm-field">Unit / Weight<input value={editing.unit || ''} onChange={e => setEditing({ ...editing, unit: e.target.value })} /></label>
        </div>
        <label className="adm-field">Main Image URL<input value={editing.images[0]?.url || ''} onChange={e => setEditing({ ...editing, images: [{ url: e.target.value, alt: editing.name }] })} /></label>
        <label className="adm-field">Description<textarea rows={3} value={editing.description || ''} onChange={e => setEditing({ ...editing, description: e.target.value })} /></label>
        <div style={{ display: 'flex', gap: 16 }}>
          <label><input type="checkbox" checked={editing.is_active} onChange={e => setEditing({ ...editing, is_active: e.target.checked })} /> Active</label>
          <label><input type="checkbox" checked={editing.is_featured} onChange={e => setEditing({ ...editing, is_featured: e.target.checked })} /> Featured</label>
          <label><input type="checkbox" checked={editing.is_trending} onChange={e => setEditing({ ...editing, is_trending: e.target.checked })} /> Trending</label>
        </div>
        <button type="submit" className="btn" style={{ alignSelf: 'flex-start' }}>Save Product</button>
      </form>
    );
  }

  return (
    <div className="adm-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input placeholder="Search products, SKU, brand" value={q} onChange={e => setQ(e.target.value)} style={{ padding: '8px 12px', border: '1px solid #E8E6E1', borderRadius: 10 }} />
          {selected.length > 0 && <>
            <button type="button" className="btn alt sm" onClick={() => bulkAction('activate')}>Activate ({selected.length})</button>
            <button type="button" className="btn alt sm" onClick={() => bulkAction('deactivate')}>Deactivate</button>
            <button type="button" className="btn sm" onClick={() => bulkAction('delete')}>Delete</button>
          </>}
        </div>
        <button type="button" className="btn sm" onClick={openNew}><Plus size={15} /> Add Product</button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th></th><th>Product</th><th>SKU</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {products.map(p => (
              <tr key={p.id}>
                <td><input type="checkbox" checked={selected.includes(p.id)} onChange={e => setSelected(s => e.target.checked ? [...s, p.id] : s.filter(x => x !== p.id))} /></td>
                <td style={{ display: 'flex', alignItems: 'center', gap: 8 }}><img src={p.image || '/Image/image.png'} alt="" style={{ width: 34, height: 34, objectFit: 'contain', background: '#F5F4F1', borderRadius: 6 }} /><strong>{p.name}</strong></td>
                <td>{p.sku}</td>
                <td>{p.category_name}</td>
                <td>{rs(Number(p.price))}</td>
                <td>{p.stock}</td>
                <td><span className={`adm-pill ${p.is_active ? 'dark' : ''}`}>{p.is_active ? 'Active' : 'Hidden'}</span></td>
                <td>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn alt sm" onClick={() => openEdit(p.id)} aria-label="Edit"><Edit2 size={14} /></button>
                    <button type="button" className="btn ghost sm" onClick={() => adminFetch(`/products/${p.id}/duplicate`, { method: 'POST', body: {} }).then(() => { notify('Duplicated'); load(); })} aria-label="Duplicate"><Copy size={14} /></button>
                    <button type="button" className="btn ghost sm" onClick={() => deleteProd(p.id)} aria-label="Delete"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CategoriesView({ notify }) {
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState({ name: '', image: '/Image/image.png', sort_order: 1 });
  const load = useCallback(() => { adminFetch('/categories').then(r => setCats(r.categories || [])).catch(e => notify(e.message)); }, [notify]);
  useEffect(() => { load(); }, [load]);

  const addCat = async e => {
    e.preventDefault();
    try {
      await adminFetch('/categories', { method: 'POST', body: form });
      setForm({ name: '', image: '/Image/image.png', sort_order: cats.length + 1 });
      notify('Category added');
      load();
    } catch (ex) { notify(ex.message); }
  };

  return (
    <div className="adm-grid-2">
      <div className="adm-card">
        <h3 style={{ margin: '0 0 12px' }}>Categories</h3>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Order</th><th>Name</th><th>Products</th><th></th></tr></thead>
            <tbody>
              {cats.map(c => (
                <tr key={c.id}>
                  <td>{c.sort_order}</td>
                  <td><strong>{c.name}</strong></td>
                  <td>{c.product_count}</td>
                  <td><button type="button" className="btn ghost sm" onClick={() => adminFetch(`/categories/${c.id}`, { method: 'DELETE' }).then(() => { notify('Deleted'); load(); }).catch(ex => notify(ex.message))}><Trash2 size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <form className="adm-card" onSubmit={addCat} style={{ display: 'flex', flexDirection: 'column', gap: 12, alignSelf: 'start' }}>
        <h3 style={{ margin: 0 }}>Add Category</h3>
        <label className="adm-field">Name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
        <label className="adm-field">Image URL<input value={form.image} onChange={e => setForm({ ...form, image: e.target.value })} /></label>
        <label className="adm-field">Sort Order<input type="number" value={form.sort_order} onChange={e => setForm({ ...form, sort_order: Number(e.target.value) })} /></label>
        <button type="submit" className="btn sm">Create Category</button>
      </form>
    </div>
  );
}

export function InventoryView({ notify }) {
  const [data, setData] = useState({ lowStock: [], logs: [] });
  const [adj, setAdj] = useState({ product_id: '', change_qty: 10, reason: 'received', note: '' });
  const load = useCallback(() => { adminFetch('/inventory').then(setData).catch(e => notify(e.message)); }, [notify]);
  useEffect(() => { load(); }, [load]);

  const submit = async e => {
    e.preventDefault();
    try {
      await adminFetch('/inventory/adjust', { method: 'POST', body: adj });
      notify('Stock adjusted');
      load();
    } catch (ex) { notify(ex.message); }
  };

  return (
    <div className="adm-grid-2">
      <div className="adm-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Low Stock ({data.lowStock.length})</h3>
          <button type="button" className="btn alt sm" onClick={() => downloadCsv(['SKU,Name,Stock', ...data.lowStock.map(p => `${p.sku},"${p.name}",${p.stock}`)].join('\n'), 'restock-needed.csv')}><Download size={14} /> Restock CSV</button>
        </div>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>SKU</th><th>Product</th><th>Stock</th></tr></thead>
            <tbody>{data.lowStock.map(p => <tr key={p.id}><td>{p.sku}</td><td>{p.name}</td><td><span className="adm-pill red">{p.stock}</span></td></tr>)}</tbody>
          </table>
        </div>
      </div>
      <div className="adm-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h3 style={{ margin: 0 }}>Adjust Stock</h3>
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="adm-field">Product ID<input type="number" required value={adj.product_id} onChange={e => setAdj({ ...adj, product_id: e.target.value })} /></label>
          <label className="adm-field">Quantity Change (+/-)<input type="number" required value={adj.change_qty} onChange={e => setAdj({ ...adj, change_qty: Number(e.target.value) })} /></label>
          <label className="adm-field">Reason
            <select value={adj.reason} onChange={e => setAdj({ ...adj, reason: e.target.value })}>
              <option value="received">Received</option>
              <option value="damaged">Damaged</option>
              <option value="correction">Correction</option>
            </select>
          </label>
          <label className="adm-field">Note<input value={adj.note} onChange={e => setAdj({ ...adj, note: e.target.value })} /></label>
          <button type="submit" className="btn sm">Apply Adjustment</button>
        </form>
        <h4 style={{ margin: '10px 0 4px' }}>Recent Logs</h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
          {data.logs.slice(0, 10).map(l => <div key={l.id}>{l.product_name}: <strong>{l.change_qty > 0 ? `+${l.change_qty}` : l.change_qty}</strong> ({l.reason})</div>)}
        </div>
      </div>
    </div>
  );
}

export function CustomersView({ notify, askReauth }) {
  const [customers, setCustomers] = useState([]);
  useEffect(() => { adminFetch('/customers').then(r => setCustomers(r.customers || [])).catch(e => notify(e.message)); }, [notify]);
  const exportCustomers = () => {
    askReauth('Confirm your password to export customer phone numbers:', async password => {
      const csv = await adminFetch('/customers/export', { method: 'POST', body: { password } });
      downloadCsv(csv, 'customers.csv');
    });
  };
  return (
    <div className="adm-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
        <h3 style={{ margin: 0 }}>Customers ({customers.length})</h3>
        <button type="button" className="btn alt sm" onClick={exportCustomers}><Download size={14} /> Export CSV</button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Name</th><th>Phone</th><th>Type</th><th>Orders</th><th>Total Spent</th></tr></thead>
          <tbody>
            {customers.map(c => (
              <tr key={c.id}>
                <td><strong>{c.name}</strong></td>
                <td>{c.phone}</td>
                <td><span className="adm-pill">{c.is_wholesale ? 'Wholesale' : 'Retail'}</span></td>
                <td>{c.order_count}</td>
                <td>{rs(Number(c.total_spent))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CouponsView({ notify }) {
  const [coupons, setCoupons] = useState([]);
  const [form, setForm] = useState({ code: '', type: 'percent', value: 10, min_order: 500, is_active: true });
  const load = useCallback(() => { adminFetch('/coupons').then(r => setCoupons(r.coupons || [])).catch(e => notify(e.message)); }, [notify]);
  useEffect(() => { load(); }, [load]);
  const save = async e => {
    e.preventDefault();
    try {
      await adminFetch('/coupons', { method: 'POST', body: form });
      setForm({ code: '', type: 'percent', value: 10, min_order: 500, is_active: true });
      notify('Coupon created');
      load();
    } catch (ex) { notify(ex.message); }
  };
  return (
    <div className="adm-grid-2">
      <div className="adm-card">
        <h3 style={{ margin: '0 0 12px' }}>Coupons</h3>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Code</th><th>Discount</th><th>Min Order</th><th>Used</th></tr></thead>
            <tbody>{coupons.map(c => <tr key={c.id}><td><strong>{c.code}</strong></td><td>{c.type === 'percent' ? `${c.value}%` : rs(Number(c.value))}</td><td>{rs(Number(c.min_order))}</td><td>{c.used_count}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
      <form className="adm-card" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 10, alignSelf: 'start' }}>
        <h3 style={{ margin: 0 }}>Create Coupon</h3>
        <label className="adm-field">Code<input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} /></label>
        <label className="adm-field">Type<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}><option value="percent">Percent (%)</option><option value="fixed">Fixed (Rs.)</option></select></label>
        <label className="adm-field">Value<input type="number" required value={form.value} onChange={e => setForm({ ...form, value: Number(e.target.value) })} /></label>
        <label className="adm-field">Min Order<input type="number" value={form.min_order} onChange={e => setForm({ ...form, min_order: Number(e.target.value) })} /></label>
        <button type="submit" className="btn sm">Save Coupon</button>
      </form>
    </div>
  );
}

export function BannersView({ notify }) {
  const [banners, setBanners] = useState([]);
  const [form, setForm] = useState({ title: '', subtitle: '', image: '/Image/34e79cf59224ac81fa60a59649ba961f.jpg', cta_text: 'Shop Now', cta_link: '#products', sort_order: 1, is_active: true });
  const load = useCallback(() => { adminFetch('/banners').then(r => setBanners(r.banners || [])).catch(e => notify(e.message)); }, [notify]);
  useEffect(() => { load(); }, [load]);
  const save = async e => {
    e.preventDefault();
    await adminFetch('/banners', { method: 'POST', body: form });
    setForm({ ...form, title: '', subtitle: '' });
    notify('Banner added');
    load();
  };
  return (
    <div className="adm-grid-2">
      <div className="adm-card">
        <h3 style={{ margin: '0 0 12px' }}>Hero Banners</h3>
        {banners.map(b => (
          <div key={b.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #E8E6E1' }}>
            <div><strong>{b.title}</strong><div style={{ fontSize: 12.5, color: '#6A6A70' }}>{b.subtitle}</div></div>
            <button type="button" className="btn ghost sm" onClick={() => adminFetch(`/banners/${b.id}`, { method: 'DELETE' }).then(() => { notify('Deleted'); load(); })}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
      <form className="adm-card" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 10, alignSelf: 'start' }}>
        <h3 style={{ margin: 0 }}>Add Banner</h3>
        <label className="adm-field">Title<input required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label className="adm-field">Subtitle<input value={form.subtitle} onChange={e => setForm({ ...form, subtitle: e.target.value })} /></label>
        <label className="adm-field">Image URL<input required value={form.image} onChange={e => setForm({ ...form, image: e.target.value })} /></label>
        <label className="adm-field">CTA Text<input value={form.cta_text} onChange={e => setForm({ ...form, cta_text: e.target.value })} /></label>
        <label className="adm-field">CTA Link<input value={form.cta_link} onChange={e => setForm({ ...form, cta_link: e.target.value })} /></label>
        <button type="submit" className="btn sm">Add Banner</button>
      </form>
    </div>
  );
}

export function MediaView({ notify }) {
  const [files, setFiles] = useState([]);
  const load = useCallback(() => { adminFetch('/media').then(r => setFiles(r.files || [])).catch(e => notify(e.message)); }, [notify]);
  useEffect(() => { load(); }, [load]);
  const upload = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      await adminFetch('/media/upload', { method: 'POST', body: fd });
      notify('Image uploaded as WebP');
      load();
    } catch (ex) { notify(ex.message); }
  };
  return (
    <div className="adm-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h3 style={{ margin: 0 }}>Media Library</h3>
        <label className="btn sm" style={{ cursor: 'pointer' }}><Upload size={14} /> Upload Image<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={upload} /></label>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
        {files.map(f => (
          <div key={f.id} style={{ border: '1px solid #E8E6E1', borderRadius: 10, padding: 8 }}>
            <img src={f.url} alt="" style={{ width: '100%', height: 110, objectFit: 'contain', background: '#F5F4F1', borderRadius: 6 }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
              <button type="button" className="btn ghost sm" onClick={() => { navigator.clipboard.writeText(f.url); notify('URL copied'); }}><Copy size={13} /></button>
              <button type="button" className="btn ghost sm" onClick={() => adminFetch(`/media/${f.id}`, { method: 'DELETE' }).then(() => { notify('Deleted'); load(); }).catch(ex => notify(ex.message))}><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportsView({ notify }) {
  const [rep, setRep] = useState({ byDay: [], byCategory: [], lowPerforming: [] });
  useEffect(() => { adminFetch('/reports').then(setRep).catch(e => notify(e.message)); }, [notify]);
  return (
    <div className="adm-grid-2">
      <div className="adm-card">
        <h3 style={{ margin: '0 0 12px' }}>Sales by Category</h3>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Category</th><th>Units</th><th>Revenue</th></tr></thead>
            <tbody>{rep.byCategory.map(c => <tr key={c.category}><td>{c.category}</td><td>{c.units}</td><td>{rs(Number(c.revenue))}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
      <div className="adm-card">
        <h3 style={{ margin: '0 0 12px' }}>Low-Performing Products</h3>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Product</th><th>Stock</th><th>Sold</th></tr></thead>
            <tbody>{rep.lowPerforming.map(p => <tr key={p.id}><td>{p.name}</td><td>{p.stock}</td><td>{p.units_sold}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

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
    <form className="adm-card" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h3 style={{ margin: 0 }}>Site &amp; Store Settings</h3>
      <div className="adm-grid-2">
        {['store_name', 'announcement_text', 'opening_hours', 'free_delivery_threshold', 'whatsapp_number', 'whatsapp_display', 'contact_email', 'contact_address', 'order_prefix'].map(k => (
          <label className="adm-field" key={k}>
            {k.replace(/_/g, ' ')}
            <input value={settings[k] || ''} onChange={e => setSettings({ ...settings, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <button type="submit" className="btn sm" style={{ alignSelf: 'flex-start' }}>Save Settings</button>
    </form>
  );
}

export function SecurityView({ notify, askReauth }) {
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="adm-grid-2">
        <div className="adm-card">
          <h3 style={{ margin: '0 0 12px' }}>Admin Users</h3>
          {data.admins.map(a => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #E8E6E1', fontSize: 13 }}>
              <div><strong>{a.name}</strong> ({a.role})<div style={{ color: '#6A6A70' }}>{a.email} · 2FA: {a.totp_enabled ? 'On' : 'Off'}</div></div>
              <button type="button" className="btn alt sm" onClick={() => askReauth('Confirm password to toggle admin status:', async password => {
                await adminFetch(`/admins/${a.id}`, { method: 'PUT', body: { is_active: !a.is_active, password } });
                notify('Admin updated');
                load();
              })}>{a.is_active ? 'Disable' : 'Enable'}</button>
            </div>
          ))}
        </div>
        <form className="adm-card" onSubmit={addAdmin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h3 style={{ margin: 0 }}>Create Admin</h3>
          <label className="adm-field">Name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
          <label className="adm-field">Email<input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
          <label className="adm-field">Temp Password (12+ chars)<input type="password" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label>
          <label className="adm-field">Role<select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}><option value="staff">Staff</option><option value="manager">Manager</option><option value="viewer">Viewer</option><option value="super_admin">Super Admin</option></select></label>
          <button type="submit" className="btn sm">Create Admin</button>
        </form>
      </div>
      <div className="adm-card">
        <h3 style={{ margin: '0 0 12px' }}>Audit Logs</h3>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Entity</th><th>IP</th></tr></thead>
            <tbody>{logs.slice(0, 40).map(l => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString()}</td><td>{l.admin_name || 'System'}</td><td><span className="adm-pill">{l.action}</span></td><td>{l.entity} {l.entity_id || ''}</td><td>{l.ip}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
