import { useState, useEffect, useCallback } from 'react';
import {
  Plus, Trash2, Upload, Copy, Check, Eye, X, Download, Warehouse, FolderTree, Image as ImageIcon, Search
} from 'lucide-react';
import { adminFetch } from '../api.js';
import { csvDownload, StatusBadge, ConfirmDialog, EmptyState, TableSkeleton } from '../components/SharedUI.jsx';

export function CategoriesView({ notify }) {
  const [cats, setCats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    adminFetch('/categories')
      .then(d => setCats(d.categories || []))
      .catch(ex => notify(ex.message))
      .finally(() => setLoading(false));
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  const saveCat = async e => {
    e.preventDefault();
    try {
      const payload = {
        name: editing.name,
        slug: editing.slug || undefined,
        image: editing.image || '',
        sort_order: Number(editing.sort_order) || 0,
        is_active: Boolean(editing.is_active)
      };
      if (editing.id) await adminFetch(`/categories/${editing.id}`, { method: 'PUT', body: payload });
      else await adminFetch('/categories', { method: 'POST', body: payload });
      notify(editing.id ? 'Category updated' : 'Category created');
      setEditing(null);
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  const toggleActive = async c => {
    try {
      await adminFetch(`/categories/${c.id}`, {
        method: 'PUT',
        body: { name: c.name, slug: c.slug, image: c.image || '', sort_order: c.sort_order || 0, is_active: !c.is_active }
      });
      notify(`${c.name} ${c.is_active ? 'deactivated' : 'activated'}`);
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  const doDelete = async () => {
    const c = confirmDel;
    setConfirmDel(null);
    if (!c) return;
    try {
      await adminFetch(`/categories/${c.id}`, { method: 'DELETE' });
      notify('Category deleted');
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Category Management</h2>
          <p>Organize catalog categories, display order, and storefront visibility.</p>
        </div>
        <button type="button" className="btn sm" onClick={() => setEditing({ name: '', slug: '', image: '', sort_order: cats.length + 1, is_active: true })}>
          <Plus size={16} /> Add Category
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : !cats.length ? (
        <div className="adm-card"><EmptyState icon={FolderTree} title="No categories yet" subtitle="Create your first product category." /></div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Category</th><th>Slug</th><th>Products</th><th>Sort Order</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
            <tbody>
              {cats.map(c => (
                <tr key={c.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <img className="adm-thumb" src={c.image || '/Image/0ecd0786e139032ab1002d7e4dfda72a.jpg'} alt={c.name} />
                      <strong>{c.name}</strong>
                    </div>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--text-muted)' }}>{c.slug}</td>
                  <td><span className="adm-pill info">{c.product_count} products</span></td>
                  <td>{c.sort_order}</td>
                  <td>
                    <button type="button" onClick={() => toggleActive(c)} style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer' }}>
                      <StatusBadge status={c.is_active ? 'active' : 'inactive'} label={c.is_active ? 'Active' : 'Inactive'} />
                    </button>
                  </td>
                  <td>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                      <button type="button" className="btn alt sm" onClick={() => setEditing({ ...c, is_active: Boolean(c.is_active) })}>Edit</button>
                      <button type="button" className="btn ghost sm" onClick={() => setConfirmDel(c)} title="Delete category"><Trash2 size={14} color="var(--danger)" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="modal" role="dialog" aria-modal="true" onClick={() => setEditing(null)}>
          <form className="adm-auth-card" onClick={e => e.stopPropagation()} onSubmit={saveCat}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontFamily: 'Sora, sans-serif' }}>{editing.id ? 'Edit Category' : 'Add Category'}</h3>
              <button type="button" className="btn ghost sm" onClick={() => setEditing(null)}><X size={16} /></button>
            </div>
            <label className="adm-field">Category Name *<input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} required /></label>
            <label className="adm-field">Slug<input value={editing.slug || ''} onChange={e => setEditing({ ...editing, slug: e.target.value })} placeholder="auto-from-name" /></label>
            <label className="adm-field">Image URL<input value={editing.image || ''} onChange={e => setEditing({ ...editing, image: e.target.value })} placeholder="/Image/catalog/..." /></label>
            <label className="adm-field">Sort Order<input type="number" value={editing.sort_order} onChange={e => setEditing({ ...editing, sort_order: e.target.value })} /></label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600 }}>
              <input type="checkbox" checked={editing.is_active} onChange={e => setEditing({ ...editing, is_active: e.target.checked })} /> Active on Storefront
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn alt sm" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn sm">Save Category</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDel)}
        title="Delete Category?"
        message={confirmDel?.product_count > 0
          ? `"${confirmDel?.name}" still contains ${confirmDel?.product_count} products. Deleting is blocked until products are moved to another category.`
          : `Delete "${confirmDel?.name}"?`}
        confirmLabel="Delete"
        onConfirm={doDelete}
        onCancel={() => setConfirmDel(null)}
      />
    </>
  );
}

export function InventoryView({ notify }) {
  const [data, setData] = useState({ summary: {}, lowStock: [], logs: [] });
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [adj, setAdj] = useState({ product_id: '', change_qty: 10, reason: 'received', note: '' });

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([adminFetch('/inventory'), adminFetch('/products?limit=100')])
      .then(([inv, pr]) => {
        setData(inv);
        setProducts(pr.products || []);
      })
      .catch(ex => notify(ex.message))
      .finally(() => setLoading(false));
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  const submitAdj = async e => {
    e.preventDefault();
    if (!adj.product_id) return notify('Select a product');
    try {
      await adminFetch('/inventory/adjust', {
        method: 'POST',
        body: { product_id: Number(adj.product_id), change_qty: Number(adj.change_qty), reason: adj.reason, note: adj.note }
      });
      notify('Stock adjusted and logged');
      setAdj({ ...adj, note: '' });
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  const exportRestockCsv = () => {
    const header = 'SKU,Product,Current Stock,Threshold,Unit\n';
    const rows = (data.lowStock || []).map(p => `"${p.sku}","${p.name}",${p.stock},${p.low_stock_threshold},"${p.unit || ''}"`).join('\n');
    csvDownload('restock-needed.csv', header + rows);
  };

  const s = data.summary || {};

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Inventory Management</h2>
          <p>Monitor stock levels, record stock movements, and export restock lists.</p>
        </div>
        <button type="button" className="btn alt sm" onClick={exportRestockCsv} disabled={!data.lowStock?.length}>
          <Download size={15} /> Export Restock CSV
        </button>
      </div>

      {/* Inventory Summary KPIs */}
      <div className="adm-kpis">
        <div className="adm-kpi"><small>Total Products</small><strong>{s.totalProducts || 0}</strong></div>
        <div className="adm-kpi"><small>Healthy Stock</small><strong style={{ color: 'var(--success)' }}>{s.inStockCount || 0}</strong></div>
        <div className="adm-kpi"><small>Low Stock</small><strong style={{ color: 'var(--warning)' }}>{s.lowStockCount || 0}</strong></div>
        <div className="adm-kpi"><small>Out of Stock</small><strong style={{ color: 'var(--danger)' }}>{s.outOfStockCount || 0}</strong></div>
        <div className="adm-kpi"><small>Total Units</small><strong>{Number(s.totalUnits || 0).toLocaleString()}</strong></div>
      </div>

      {/* Stock Adjustment Form */}
      <form className="adm-card" onSubmit={submitAdj}>
        <div className="adm-card-hdr"><h3>Quick Stock Adjustment</h3></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, alignItems: 'end' }}>
          <label className="adm-field">
            Product *
            <select value={adj.product_id} onChange={e => setAdj({ ...adj, product_id: e.target.value })} required>
              <option value="">Select Product</option>
              {products.map(p => <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>)}
            </select>
          </label>
          <label className="adm-field">
            Change (+/-) *
            <input type="number" value={adj.change_qty} onChange={e => setAdj({ ...adj, change_qty: e.target.value })} required />
          </label>
          <label className="adm-field">
            Reason *
            <select value={adj.reason} onChange={e => setAdj({ ...adj, reason: e.target.value })}>
              <option value="received">Stock Received</option>
              <option value="damaged">Damaged / Expired</option>
              <option value="correction">Inventory Correction</option>
            </select>
          </label>
          <label className="adm-field">
            Note
            <input placeholder="Optional note" value={adj.note} onChange={e => setAdj({ ...adj, note: e.target.value })} />
          </label>
          <button type="submit" className="btn sm">Apply Adjustment</button>
        </div>
      </form>

      {/* Low Stock Alerts & Movement History */}
      <div className="adm-grid-2">
        <div className="adm-card">
          <div className="adm-card-hdr"><h3>Restock Warnings ({data.lowStock?.length || 0})</h3></div>
          {loading ? <TableSkeleton rows={4} cols={3} /> : !data.lowStock?.length ? (
            <EmptyState icon={Warehouse} title="No restock alerts" subtitle="All products are above their low-stock thresholds." />
          ) : (
            <div className="adm-table-wrap" style={{ border: 0, boxShadow: 'none' }}>
              <table className="adm-table">
                <thead><tr><th>Product</th><th>SKU</th><th>Stock</th></tr></thead>
                <tbody>
                  {data.lowStock.map(p => (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.sku}</td>
                      <td><StatusBadge status={p.stock <= 0 ? 'out' : 'low'} label={`${p.stock} / ${p.low_stock_threshold}`} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="adm-card">
          <div className="adm-card-hdr"><h3>Recent Stock Movements</h3></div>
          {loading ? <TableSkeleton rows={4} cols={4} /> : !data.logs?.length ? (
            <EmptyState title="No movements recorded yet" subtitle="Stock adjustments and order deductions appear here." />
          ) : (
            <div className="adm-table-wrap" style={{ border: 0, boxShadow: 'none' }}>
              <table className="adm-table">
                <thead><tr><th>Product</th><th>Change</th><th>Reason</th><th>Admin</th><th>Date</th></tr></thead>
                <tbody>
                  {data.logs.map(l => (
                    <tr key={l.id}>
                      <td><strong>{l.product_name}</strong></td>
                      <td><StatusBadge status={l.change_qty > 0 ? 'in' : 'danger'} label={`${l.change_qty > 0 ? '+' : ''}${l.change_qty}`} /></td>
                      <td style={{ textTransform: 'capitalize' }}>{l.reason}</td>
                      <td>{l.admin_name || 'System'}</td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(l.created_at).toLocaleDateString()}</td>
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

export function MediaView({ notify }) {
  const [files, setFiles] = useState([]);
  const [catalogImages, setCatalogImages] = useState([]);
  const [tab, setTab] = useState('catalog'); // catalog | uploaded
  const [q, setQ] = useState('');
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [copiedUrl, setCopiedUrl] = useState('');
  const [confirmDel, setConfirmDel] = useState(null);

  const load = useCallback(() => {
    adminFetch('/media')
      .then(d => {
        setFiles(d.files || []);
        setCatalogImages(d.catalogImages || []);
      })
      .catch(ex => notify(ex.message));
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  const upload = async file => {
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      await adminFetch('/media/upload', { method: 'POST', body: fd });
      notify('Image uploaded and optimized to WebP');
      setTab('uploaded');
      load();
    } catch (ex) {
      notify(ex.message);
    } finally {
      setUploading(false);
    }
  };

  const copyUrl = url => {
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedUrl(url);
      notify('Image URL copied');
      setTimeout(() => setCopiedUrl(''), 1800);
    }).catch(() => {});
  };

  const doDelete = async () => {
    const f = confirmDel;
    setConfirmDel(null);
    if (!f) return;
    try {
      await adminFetch(`/media/${f.id}`, { method: 'DELETE' });
      notify('Media deleted');
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  const qLower = q.trim().toLowerCase();
  const visibleCatalog = catalogImages.filter(c => !qLower || (c.alt || '').toLowerCase().includes(qLower) || c.url.toLowerCase().includes(qLower));
  const visibleFiles = files.filter(f => !qLower || f.filename.toLowerCase().includes(qLower));

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Media Library</h2>
          <p>Browse product catalog photography, upload optimized WebP assets, and copy URLs.</p>
        </div>
        <label className="btn sm" style={{ cursor: 'pointer' }}>
          <Upload size={15} /> {uploading ? 'Uploading...' : 'Upload Image'}
          <input type="file" accept="image/*" hidden disabled={uploading} onChange={e => upload(e.target.files?.[0])} />
        </label>
      </div>

      <div className="adm-filter-bar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className={`btn sm ${tab === 'catalog' ? '' : 'alt'}`} onClick={() => setTab('catalog')}>
            Catalog Images ({catalogImages.length})
          </button>
          <button type="button" className={`btn sm ${tab === 'uploaded' ? '' : 'alt'}`} onClick={() => setTab('uploaded')}>
            Uploaded Media ({files.length})
          </button>
        </div>
        <div style={{ position: 'relative', width: 'min(280px, 100%)' }}>
          <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: 11 }} />
          <input className="adm-input" style={{ width: '100%', paddingLeft: 30 }} placeholder="Filter by filename or product..." value={q} onChange={e => setQ(e.target.value)} />
        </div>
      </div>

      {tab === 'catalog' ? (
        visibleCatalog.length === 0 ? (
          <div className="adm-card"><EmptyState icon={ImageIcon} title="No matching catalog images" subtitle="Try another search term." /></div>
        ) : (
          <div className="adm-media-grid">
            {visibleCatalog.slice(0, 80).map((c, idx) => (
              <div className="adm-media-card" key={`${c.url}-${idx}`}>
                <div className="adm-media-thumb" onClick={() => setPreview({ url: c.url, title: c.alt || c.url })}>
                  <img src={c.url} alt={c.alt} loading="lazy" />
                </div>
                <div className="adm-media-body">
                  <strong style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.alt || 'Catalog Image'}</strong>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                    <span>Used by {c.usage_count}</span>
                    <button type="button" className="btn ghost sm" style={{ padding: '2px 6px' }} onClick={() => copyUrl(c.url)} title="Copy URL">
                      {copiedUrl === c.url ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        visibleFiles.length === 0 ? (
          <div className="adm-card"><EmptyState icon={ImageIcon} title="No uploaded media yet" subtitle="Upload an image above to convert it to WebP and store it here." /></div>
        ) : (
          <div className="adm-media-grid">
            {visibleFiles.map(f => (
              <div className="adm-media-card" key={f.id}>
                <div className="adm-media-thumb" onClick={() => setPreview({ url: f.url, title: f.filename })}>
                  <img src={f.url} alt={f.filename} loading="lazy" />
                </div>
                <div className="adm-media-body">
                  <strong style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.filename}</strong>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{Math.round((f.size_bytes || 0) / 1024)} KB · WebP</span>
                  <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                    <button type="button" className="btn alt sm" style={{ flex: 1, padding: '5px 8px' }} onClick={() => copyUrl(f.url)}>
                      {copiedUrl === f.url ? <Check size={13} /> : <Copy size={13} />} Copy
                    </button>
                    <button type="button" className="btn ghost sm" onClick={() => setPreview({ url: f.url, title: f.filename })} aria-label="Preview"><Eye size={13} /></button>
                    <button type="button" className="btn ghost sm" onClick={() => setConfirmDel(f)} aria-label="Delete"><Trash2 size={13} color="var(--danger)" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {preview && (
        <div className="modal" role="dialog" aria-modal="true" onClick={() => setPreview(null)}>
          <div className="adm-auth-card" style={{ width: 'min(580px, 100%)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{preview.title}</strong>
              <button type="button" className="btn ghost sm" onClick={() => setPreview(null)}><X size={16} /></button>
            </div>
            <img src={preview.url} alt={preview.title} style={{ width: '100%', maxHeight: 420, objectFit: 'contain', background: 'var(--surface-alt)', borderRadius: 10 }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <code style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{preview.url}</code>
              <button type="button" className="btn alt sm" onClick={() => copyUrl(preview.url)}><Copy size={13} /> Copy URL</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDel)}
        title="Delete Uploaded File?"
        message={`Delete "${confirmDel?.filename}"? Files currently used by a product or banner cannot be deleted.`}
        confirmLabel="Delete"
        onConfirm={doDelete}
        onCancel={() => setConfirmDel(null)}
      />
    </>
  );
}
