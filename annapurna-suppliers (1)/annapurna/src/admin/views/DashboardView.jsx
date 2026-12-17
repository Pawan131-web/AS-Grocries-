import { useState, useEffect } from 'react';
import {
  DollarSign, ShoppingBag, Package, Users, Clock, AlertTriangle,
  Plus, Upload, FolderTree, Warehouse, TrendingUp, TrendingDown, BarChart3
} from 'lucide-react';
import { adminFetch } from '../api.js';
import { rs, StatusBadge, EmptyState } from '../components/SharedUI.jsx';

function pctChange(curr, prev) {
  if (!prev || prev <= 0) return null;
  return Math.round(((curr - prev) / prev) * 100);
}

function TrendBadge({ pct }) {
  if (pct === null || pct === undefined) return <span className="adm-trend flat">No prior data</span>;
  if (pct > 0) return <span className="adm-trend up"><TrendingUp size={12} /> +{pct}%</span>;
  if (pct < 0) return <span className="adm-trend down"><TrendingDown size={12} /> {pct}%</span>;
  return <span className="adm-trend flat">0%</span>;
}

export function DashboardView({ onOpenOrder, onNavigate }) {
  const [days, setDays] = useState(14);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminFetch(`/dashboard?days=${days}`)
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [days]);

  if (loading && !data) {
    return (
      <div className="adm-kpis">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="adm-kpi"><div className="adm-skel" style={{ height: 68 }} /></div>
        ))}
      </div>
    );
  }

  if (!data) return <EmptyState title="Unable to load dashboard" subtitle="Check your database connection and refresh." />;

  const kpiAll = data.kpiAll || {};
  const period = data.kpiPeriod || {};
  const revTrend = pctChange(period.revenue, period.prevRevenue);
  const ordTrend = pctChange(period.orders, period.prevOrders);

  const maxRev = Math.max(1, ...(data.dailySales || []).map(d => Number(d.revenue) || 0));
  const maxCatRev = Math.max(1, ...(data.salesByCategory || []).map(c => Number(c.revenue) || 0));
  const totalStatusOrders = (data.statusCounts || []).reduce((s, r) => s + Number(r.cnt || 0), 0) || 1;

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Business Overview</h2>
          <p>Live store performance, inventory health, and recent activity across Kathmandu Valley.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <label style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Range:
            <select className="adm-select" value={days} onChange={e => setDays(Number(e.target.value))}>
              <option value={7}>Last 7 days</option>
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </label>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="adm-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Quick Actions</strong>
        <div className="adm-quick-actions">
          <button type="button" className="btn sm" onClick={() => onNavigate && onNavigate('products', { openAddProduct: true })}><Plus size={15} /> Add Product</button>
          <button type="button" className="btn alt sm" onClick={() => onNavigate && onNavigate('orders')}><ShoppingBag size={15} /> Manage Orders</button>
          <button type="button" className="btn alt sm" onClick={() => onNavigate && onNavigate('categories')}><FolderTree size={15} /> Add Category</button>
          <button type="button" className="btn alt sm" onClick={() => onNavigate && onNavigate('media')}><Upload size={15} /> Upload Images</button>
          <button type="button" className="btn alt sm" onClick={() => onNavigate && onNavigate('inventory')}><Warehouse size={15} /> View Inventory</button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="adm-kpis">
        <div className="adm-kpi">
          <div className="adm-kpi-top">
            <small>Total Revenue ({days}d)</small>
            <span className="adm-kpi-ico green"><DollarSign size={17} /></span>
          </div>
          <strong>{rs(period.revenue || 0)}</strong>
          <div className="adm-kpi-foot">
            <span>All-time: {rs(kpiAll.totalRevenue || 0)}</span>
            <TrendBadge pct={revTrend} />
          </div>
        </div>

        <div className="adm-kpi">
          <div className="adm-kpi-top">
            <small>Total Orders ({days}d)</small>
            <span className="adm-kpi-ico blue"><ShoppingBag size={17} /></span>
          </div>
          <strong>{period.orders || 0}</strong>
          <div className="adm-kpi-foot">
            <span>All-time: {kpiAll.totalOrders || 0}</span>
            <TrendBadge pct={ordTrend} />
          </div>
        </div>

        <div className="adm-kpi">
          <div className="adm-kpi-top">
            <small>Total Products</small>
            <span className="adm-kpi-ico brand"><Package size={17} /></span>
          </div>
          <strong>{kpiAll.totalProducts || 0}</strong>
          <div className="adm-kpi-foot">
            <span>Active catalog items</span>
            <button type="button" className="btn ghost sm" style={{ padding: '2px 6px', fontSize: 11.5 }} onClick={() => onNavigate && onNavigate('products')}>View</button>
          </div>
        </div>

        <div className="adm-kpi">
          <div className="adm-kpi-top">
            <small>Total Customers</small>
            <span className="adm-kpi-ico blue"><Users size={17} /></span>
          </div>
          <strong>{kpiAll.totalCustomers || 0}</strong>
          <div className="adm-kpi-foot">
            <span>New {data.customerSplit?.newCustomers || 0} · Repeat {data.customerSplit?.repeatCustomers || 0}</span>
          </div>
        </div>

        <div className="adm-kpi">
          <div className="adm-kpi-top">
            <small>Pending Orders</small>
            <span className="adm-kpi-ico amber"><Clock size={17} /></span>
          </div>
          <strong>{kpiAll.pendingOrders || 0}</strong>
          <div className="adm-kpi-foot">
            <span>Awaiting confirmation</span>
            {kpiAll.pendingOrders > 0 && <span className="adm-pill warn">Action needed</span>}
          </div>
        </div>

        <div className="adm-kpi">
          <div className="adm-kpi-top">
            <small>Low / Out of Stock</small>
            <span className="adm-kpi-ico brand"><AlertTriangle size={17} /></span>
          </div>
          <strong>{(kpiAll.lowStockCount || 0) + (kpiAll.outOfStockCount || 0)}</strong>
          <div className="adm-kpi-foot">
            <span>{kpiAll.lowStockCount || 0} low · {kpiAll.outOfStockCount || 0} out</span>
            <button type="button" className="btn ghost sm" style={{ padding: '2px 6px', fontSize: 11.5 }} onClick={() => onNavigate && onNavigate('inventory')}>Restock</button>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="adm-grid-2">
        <div className="adm-card">
          <div className="adm-card-hdr">
            <h3>Revenue Trend (Last {days} Days)</h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>AOV (30d): <strong>{rs(data.kpi30d?.aov || 0)}</strong></span>
          </div>
          {!data.dailySales?.length ? (
            <EmptyState icon={BarChart3} title="No sales in this range" subtitle="Orders placed via the storefront or WhatsApp will chart here." />
          ) : (
            <div className="adm-chart-bars" role="img" aria-label="Daily revenue bar chart">
              {data.dailySales.map(d => (
                <div className="adm-bar-col" key={d.day} title={`${d.day}: ${rs(d.revenue)} (${d.orders} orders)`}>
                  <div className="adm-bar" style={{ height: `${Math.max(6, Math.round((Number(d.revenue) / maxRev) * 100))}%` }} />
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{d.day.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="adm-card">
          <div className="adm-card-hdr">
            <h3>Orders by Status &amp; Category Sales</h3>
          </div>
          {!data.statusCounts?.length ? (
            <EmptyState title="No order activity yet" subtitle="Order status distribution and category breakdown will appear here." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {data.statusCounts.map(s => (
                  <div key={s.status} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--adm-table-head)', border: '1px solid var(--adm-border)', padding: '5px 10px', borderRadius: 9 }}>
                    <StatusBadge status={s.status} />
                    <strong style={{ fontSize: 13 }}>{s.cnt}</strong>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>({Math.round((Number(s.cnt) / totalStatusOrders) * 100)}%)</span>
                  </div>
                ))}
              </div>
              {data.salesByCategory?.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <small style={{ fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Top Categories by Revenue</small>
                  {data.salesByCategory.map(c => (
                    <div key={c.category}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 3 }}>
                        <span>{c.category}</span>
                        <strong>{rs(c.revenue)}</strong>
                      </div>
                      <div className="adm-progress-track">
                        <div className="adm-progress-fill" style={{ width: `${Math.round((Number(c.revenue) / maxCatRev) * 100)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Top Products & Low Stock */}
      <div className="adm-grid-2">
        <div className="adm-card">
          <div className="adm-card-hdr"><h3>Top-Selling Products</h3></div>
          {!data.topProducts?.length ? (
            <EmptyState title="No product sales yet" subtitle="Top-selling items will rank here once orders come in." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.topProducts.map((p, idx) => (
                <div key={p.product_id || p.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingBottom: 8, borderBottom: '1px solid var(--adm-border)', fontSize: 13.5 }}>
                  <span><strong style={{ color: 'var(--accent-text)', marginRight: 6 }}>#{idx + 1}</strong>{p.name}</span>
                  <span style={{ whiteSpace: 'nowrap' }}><strong>{p.units}</strong> units · <strong>{rs(p.revenue)}</strong></span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="adm-card">
          <div className="adm-card-hdr">
            <h3>Low-Stock Alerts</h3>
            <button type="button" className="btn ghost sm" onClick={() => onNavigate && onNavigate('inventory')}>Open Inventory</button>
          </div>
          {!data.lowStock?.length ? (
            <EmptyState title="All products well stocked" subtitle="No active products are currently at or below their low-stock threshold." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.lowStock.map(p => (
                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, paddingBottom: 6, borderBottom: '1px solid var(--adm-border)' }}>
                  <span><strong>{p.name}</strong> <span style={{ color: 'var(--text-muted)' }}>({p.sku})</span></span>
                  <StatusBadge status={p.stock <= 0 ? 'out' : 'low'} label={p.stock <= 0 ? 'Out of stock' : `${p.stock} left`} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders */}
      <div className="adm-card">
        <div className="adm-card-hdr">
          <h3>Recent Orders</h3>
          <button type="button" className="btn ghost sm" onClick={() => onNavigate && onNavigate('orders')}>View All Orders</button>
        </div>
        {!data.recentOrders?.length ? (
          <EmptyState title="No orders placed yet" subtitle="Orders submitted through your storefront WhatsApp flow will appear here." />
        ) : (
          <div className="adm-table-wrap" style={{ boxShadow: 'none', border: 0 }}>
            <table className="adm-table">
              <thead><tr><th>Order #</th><th>Customer</th><th>Total</th><th>Status</th><th>Date</th><th></th></tr></thead>
              <tbody>
                {data.recentOrders.map(o => (
                  <tr key={o.id}>
                    <td><strong>{o.order_number}</strong></td>
                    <td>{o.customer_name}</td>
                    <td><strong>{rs(o.total)}</strong></td>
                    <td><StatusBadge status={o.status} /></td>
                    <td style={{ color: 'var(--text-muted)' }}>{new Date(o.created_at).toLocaleString()}</td>
                    <td><button type="button" className="btn alt sm" onClick={() => onOpenOrder(o.id)}>View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
