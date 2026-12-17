import { useState, useEffect, useCallback } from 'react';
import {
  Plus, Search, Eye, Pencil, Copy, Trash2, RotateCcw, X, Star, Flame,
  Package, DollarSign, Warehouse, Image as ImageIcon, FileText, Tag, FilterX
} from 'lucide-react';
import { adminFetch } from '../api.js';
import {
  rs, StatusBadge, PaginationBar, ConfirmDialog, TableSkeleton, EmptyState
} from '../components/SharedUI.jsx';

const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const EMPTY_FILTERS = {
  q: '',
  category_id: '',
  brand: '',
  status: '',
  flag: '',
  stock: '',
  min_price: '',
  max_price: '',
  sort: 'newest',
  deleted: false
};

export function ProductsView({ notify, askReauth, initialQuery = '', launchAction = null }) {
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [brands, setBrands] = useState([]);
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS, q: initialQuery || '' });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState([]);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null); // { type: 'single'|'bulk', id?, name? }
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaItems, setMediaItems] = useState([]);
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const openNewModal = useCallback((catList = cats) => {
    setFormErr('');
    setEditing({
      name: '',
      sku: '',
      slug: '',
      category_id: catList[0]?.id || '',
      brand: '',
      description: '',
      price: '',
      old_price: '',
      stock: 50,
      low_stock_threshold: 15,
      unit: '',
      shelf_life: '',
      origin: '',
      storage: '',
      ingredients: '',
      is_active: true,
      is_featured: false,
      is_trending: false,
      images: []
    });
  }, [cats]);

  useEffect(() => {
    if (initialQuery !== undefined) {
      setFilters(f => ({ ...f, q: initialQuery }));
      setPage(1);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (launchAction?.type === 'new') {
      openNewModal();
    }
  }, [launchAction, openNewModal]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      p.set('page', String(page));
      p.set('limit', String(limit));
      p.set('sort', filters.sort);
      if (filters.q.trim()) p.set('q', filters.q.trim());
      if (filters.category_id) p.set('category_id', filters.category_id);
      if (filters.brand) p.set('brand', filters.brand);
      if (filters.status) p.set('status', filters.status);
      if (filters.flag === 'featured') p.set('featured', '1');
      if (filters.flag === 'trending') p.set('trending', '1');
      if (filters.stock) p.set('stock', filters.stock);
      if (filters.min_price !== '') p.set('min_price', filters.min_price);
      if (filters.max_price !== '') p.set('max_price', filters.max_price);
      if (filters.deleted) p.set('deleted', '1');

      const [pr, cr] = await Promise.all([
        adminFetch(`/products?${p.toString()}`),
        adminFetch('/categories')
      ]);
      setProducts(pr.products || []);
      setTotal(Number(pr.total ?? (pr.products?.length || 0)));
      setTotalPages(Number(pr.totalPages || 1));
      setBrands(pr.brands || []);
      setCats(cr.categories || []);
      setSelected([]);
    } catch (ex) {
      notify(ex.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [page, limit, filters, notify]);

  useEffect(() => { load(); }, [load]);

  const updateFilter = (key, val) => {
    setFilters(prev => ({ ...prev, [key]: val }));
    setPage(1);
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    filters.q || filters.category_id || filters.brand || filters.status ||
    filters.flag || filters.stock || filters.min_price !== '' || filters.max_price !== '' || filters.deleted
  );

  const openEdit = async id => {
    try {
      const data = await adminFetch(`/products/${id}`);
      setFormErr('');
      setEditing({
        ...data.product,
        old_price: data.product.old_price || '',
        is_active: Boolean(data.product.is_active),
        is_featured: Boolean(data.product.is_featured),
        is_trending: Boolean(data.product.is_trending),
        images: (data.images || []).map(im => ({ url: im.url, alt: im.alt }))
      });
    } catch (ex) {
      notify(ex.message);
    }
  };

  const saveProduct = async e => {
    e.preventDefault();
    setFormErr('');
    if (!editing.name?.trim()) return setFormErr('Product name is required.');
    if (!editing.sku?.trim()) return setFormErr('SKU is required.');
    if (!editing.category_id) return setFormErr('Please select a category.');
    const priceNum = Number(editing.price);
    if (!Number.isFinite(priceNum) || priceNum < 0) return setFormErr('Enter a valid non-negative price.');

    setSaving(true);
    try {
      const payload = {
        sku: editing.sku.trim(),
        name: editing.name.trim(),
        slug: (editing.slug || slugify(editing.name)).trim(),
        category_id: Number(editing.category_id),
        brand: (editing.brand || '').trim(),
        description: editing.description || '',
        price: priceNum,
        old_price: editing.old_price ? Number(editing.old_price) : null,
        stock: Number(editing.stock) || 0,
        low_stock_threshold: Number(editing.low_stock_threshold) || 15,
        unit: editing.unit || '',
        shelf_life: editing.shelf_life || '',
        origin: editing.origin || '',
        storage: editing.storage || '',
        ingredients: editing.ingredients || '',
        is_active: Boolean(editing.is_active),
        is_featured: Boolean(editing.is_featured),
        is_trending: Boolean(editing.is_trending),
        images: editing.images || []
      };
      if (editing.id) {
        await adminFetch(`/products/${editing.id}`, { method: 'PUT', body: payload });
        notify('Product updated');
      } else {
        await adminFetch('/products', { method: 'POST', body: payload });
        notify('Product created');
      }
      setEditing(null);
      load();
    } catch (ex) {
      setFormErr(ex.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async p => {
    try {
      await adminFetch('/products/bulk', {
        method: 'POST',
        body: { ids: [p.id], action: p.is_active ? 'deactivate' : 'activate' }
      });
      notify(`${p.name} ${p.is_active ? 'deactivated' : 'activated'}`);
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  const duplicateProduct = async id => {
    try {
      await adminFetch(`/products/${id}/duplicate`, { method: 'POST', body: {} });
      notify('Product duplicated');
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  const restoreProduct = async id => {
    try {
      await adminFetch(`/products/${id}/restore`, { method: 'POST', body: {} });
      notify('Product restored');
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  const executeConfirmedDelete = () => {
    const target = confirmDel;
    setConfirmDel(null);
    if (!target) return;

    if (target.type === 'single') {
      askReauth(`Confirm password to delete "${target.name}"`, async password => {
        await adminFetch(`/products/${target.id}`, { method: 'DELETE', body: { password } });
        notify('Product deleted');
        load();
      });
    } else if (target.type === 'bulk') {
      askReauth(`Confirm password to delete ${selected.length} selected products`, async password => {
        await adminFetch('/products/bulk', { method: 'POST', body: { ids: selected, action: 'delete', password } });
        setSelected([]);
        notify('Selected products deleted');
        load();
      });
    }
  };

  const bulkAction = async action => {
    if (!selected.length) return;
    if (action === 'delete') {
      setConfirmDel({ type: 'bulk' });
      return;
    }
    try {
      await adminFetch('/products/bulk', { method: 'POST', body: { ids: selected, action } });
      setSelected([]);
      notify(`Updated ${selected.length} products`);
      load();
    } catch (ex) {
      notify(ex.message);
    }
  };

  const uploadProductImg = async file => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await adminFetch('/media/upload', { method: 'POST', body: fd });
      setEditing(prev => ({ ...prev, images: [...(prev.images || []), { url: res.url, alt: prev.name || 'Product' }] }));
      notify('Image uploaded');
    } catch (ex) {
      notify(ex.message);
    }
  };

  const openMediaPicker = async () => {
    setMediaPickerOpen(true);
    try {
      const res = await adminFetch('/media');
      const combined = [
        ...(res.files || []).map(f => ({ url: f.url, alt: f.filename })),
        ...(res.catalogImages || []).map(c => ({ url: c.url, alt: c.alt || 'Catalog image' }))
      ];
      setMediaItems(combined);
    } catch {
      setMediaItems([]);
    }
  };

  const allOnPageSelected = products.length > 0 && products.every(p => selected.includes(p.id));

  return (
    <>
      <div className="adm-page-hdr">
        <div>
          <h2>Product Catalog</h2>
          <p>Search, filter, paginate, and manage your store inventory and pricing.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn alt sm" onClick={() => updateFilter('deleted', !filters.deleted)}>
            {filters.deleted ? 'Show Active Catalog' : 'View Trash'}
          </button>
          <button type="button" className="btn sm" onClick={() => openNewModal()}>
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="adm-filter-bar">
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: 11 }} />
          <input
            className="adm-input"
            style={{ width: '100%', paddingLeft: 30 }}
            placeholder="Search name, SKU, or brand..."
            value={filters.q}
            onChange={e => updateFilter('q', e.target.value)}
            aria-label="Search products"
          />
        </div>

        <select className="adm-select" value={filters.category_id} onChange={e => updateFilter('category_id', e.target.value)} aria-label="Filter by category">
          <option value="">All Categories</option>
          {cats.map(c => <option key={c.id} value={c.id}>{c.name} ({c.product_count})</option>)}
        </select>

        <select className="adm-select" value={filters.brand} onChange={e => updateFilter('brand', e.target.value)} aria-label="Filter by brand">
          <option value="">All Brands</option>
          {brands.map(b => <option key={b} value={b}>{b}</option>)}
        </select>

        <select className="adm-select" value={filters.status} onChange={e => updateFilter('status', e.target.value)} aria-label="Filter by status">
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>

        <select className="adm-select" value={filters.stock} onChange={e => updateFilter('stock', e.target.value)} aria-label="Filter by stock">
          <option value="">All Stock</option>
          <option value="in">In Stock</option>
          <option value="low">Low Stock</option>
          <option value="out">Out of Stock</option>
        </select>

        <select className="adm-select" value={filters.flag} onChange={e => updateFilter('flag', e.target.value)} aria-label="Filter by highlight">
          <option value="">Featured / Trending</option>
          <option value="featured">Featured Only</option>
          <option value="trending">Trending Only</option>
        </select>

        <input
          type="number"
          className="adm-input"
          style={{ width: 92 }}
          placeholder="Min Rs."
          value={filters.min_price}
          onChange={e => updateFilter('min_price', e.target.value)}
          aria-label="Minimum price"
        />
        <input
          type="number"
          className="adm-input"
          style={{ width: 92 }}
          placeholder="Max Rs."
          value={filters.max_price}
          onChange={e => updateFilter('max_price', e.target.value)}
          aria-label="Maximum price"
        />

        <select className="adm-select" value={filters.sort} onChange={e => updateFilter('sort', e.target.value)} aria-label="Sort products">
          <option value="newest">Sort: Newest</option>
          <option value="oldest">Sort: Oldest</option>
          <option value="name_asc">Name: A–Z</option>
          <option value="name_desc">Name: Z–A</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
          <option value="stock_asc">Stock: Lowest</option>
          <option value="stock_desc">Stock: Highest</option>
        </select>

        {hasActiveFilters && (
          <button type="button" className="btn ghost sm" onClick={clearFilters}>
            <FilterX size={14} /> Clear
          </button>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selected.length > 0 && (
        <div className="adm-card" style={{ padding: '10px 16px', background: 'var(--accent-soft)', borderColor: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <strong style={{ fontSize: 13.5, color: 'var(--accent-text)' }}>{selected.length} products selected</strong>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn alt sm" onClick={() => bulkAction('activate')}>Activate</button>
            <button type="button" className="btn alt sm" onClick={() => bulkAction('deactivate')}>Deactivate</button>
            <button type="button" className="btn sm" onClick={() => bulkAction('delete')}>Delete Selected</button>
          </div>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={8} cols={9} />
      ) : !products.length ? (
        <div className="adm-card">
          <EmptyState
            icon={Package}
            title="No products match these filters"
            subtitle="Try clearing your search or filter criteria, or add a new product."
            action={hasActiveFilters ? <button type="button" className="btn alt sm" onClick={clearFilters}>Clear Filters</button> : null}
          />
        </div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th style={{ width: 34 }}>
                  <input
                    type="checkbox"
                    aria-label="Select all on page"
                    checked={allOnPageSelected}
                    onChange={e => setSelected(e.target.checked ? products.map(p => p.id) : [])}
                  />
                </th>
                <th>Product</th>
                <th>SKU</th>
                <th>Category</th>
                <th>Brand</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Flags</th>
                <th>Updated</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map(p => {
                const stockTone = p.stock <= 0 ? 'out' : p.stock <= p.low_stock_threshold ? 'low' : 'in';
                return (
                  <tr key={p.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${p.name}`}
                        checked={selected.includes(p.id)}
                        onChange={e => setSelected(prev => e.target.checked ? [...prev, p.id] : prev.filter(x => x !== p.id))}
                      />
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 210 }}>
                        <img className="adm-thumb" src={p.image || '/Image/0ecd0786e139032ab1002d7e4dfda72a.jpg'} alt={p.name} loading="lazy" />
                        <div>
                          <strong style={{ display: 'block', lineHeight: 1.3 }}>{p.name}</strong>
                          {p.unit && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{p.unit}</span>}
                        </div>
                      </div>
                    </td>
                    <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--text-muted)' }}>{p.sku}</td>
                    <td>{p.category_name}</td>
                    <td>{p.brand || <span style={{ color: 'var(--text-muted)' }}>—</span>}</td>
                    <td>
                      <strong>{rs(p.price)}</strong>
                      {Number(p.old_price) > Number(p.price) && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textDecoration: 'line-through' }}>{rs(p.old_price)}</div>
                      )}
                    </td>
                    <td>
                      <StatusBadge
                        status={stockTone}
                        label={p.stock <= 0 ? 'Out (0)' : p.stock <= p.low_stock_threshold ? `Low (${p.stock})` : `${p.stock} in stock`}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => toggleActive(p)}
                        title="Toggle active status"
                        style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer' }}
                      >
                        <StatusBadge status={p.is_active ? 'active' : 'inactive'} label={p.is_active ? 'Active' : 'Inactive'} />
                      </button>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {Boolean(p.is_featured) && <span className="adm-pill info" title="Featured"><Star size={11} /></span>}
                        {Boolean(p.is_trending) && <span className="adm-pill warn" title="Trending"><Flame size={11} /></span>}
                        {!p.is_featured && !p.is_trending && <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>}
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {p.updated_at ? new Date(p.updated_at).toLocaleDateString() : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 5 }}>
                        <button type="button" className="btn ghost sm" onClick={() => setViewing(p)} title="View details" aria-label={`View ${p.name}`}>
                          <Eye size={14} />
                        </button>
                        {!filters.deleted ? (
                          <>
                            <button type="button" className="btn alt sm" onClick={() => openEdit(p.id)} title="Edit product" aria-label={`Edit ${p.name}`}>
                              <Pencil size={13} />
                            </button>
                            <button type="button" className="btn ghost sm" onClick={() => duplicateProduct(p.id)} title="Duplicate product" aria-label={`Duplicate ${p.name}`}>
                              <Copy size={13} />
                            </button>
                            <button type="button" className="btn ghost sm" onClick={() => setConfirmDel({ type: 'single', id: p.id, name: p.name })} title="Delete product" aria-label={`Delete ${p.name}`}>
                              <Trash2 size={14} color="var(--danger)" />
                            </button>
                          </>
                        ) : (
                          <button type="button" className="btn alt sm" onClick={() => restoreProduct(p.id)}>
                            <RotateCcw size={13} /> Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Server-side Pagination */}
      <PaginationBar
        page={page}
        totalPages={totalPages}
        total={total}
        limit={limit}
        label="products"
        onPage={p => setPage(p)}
        onLimit={n => { setLimit(n); setPage(1); }}
      />

      {/* Quick View Modal */}
      {viewing && (
        <div className="modal" role="dialog" aria-modal="true" onClick={() => setViewing(null)}>
          <div className="adm-auth-card" style={{ width: 'min(540px, 100%)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontFamily: 'Sora, sans-serif' }}>{viewing.name}</h3>
              <button type="button" className="btn ghost sm" onClick={() => setViewing(null)}><X size={16} /></button>
            </div>
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
              <img src={viewing.image || '/Image/0ecd0786e139032ab1002d7e4dfda72a.jpg'} alt={viewing.name} style={{ width: 120, height: 120, objectFit: 'contain', borderRadius: 10, border: '1px solid var(--border)', background: '#F5F4F1' }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13.5 }}>
                <div><strong>SKU:</strong> {viewing.sku}</div>
                <div><strong>Category:</strong> {viewing.category_name}</div>
                <div><strong>Brand:</strong> {viewing.brand || 'Unspecified'}</div>
                <div><strong>Price:</strong> {rs(viewing.price)} {Number(viewing.old_price) > Number(viewing.price) && <span style={{ textDecoration: 'line-through', color: 'var(--text-muted)' }}>{rs(viewing.old_price)}</span>}</div>
                <div><strong>Stock:</strong> {viewing.stock} {viewing.unit}</div>
              </div>
            </div>
            {viewing.description && <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>{viewing.description}</p>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn alt sm" onClick={() => setViewing(null)}>Close</button>
              <button type="button" className="btn sm" onClick={() => { const id = viewing.id; setViewing(null); openEdit(id); }}>Edit Product</button>
            </div>
          </div>
        </div>
      )}

      {/* Sectioned Create / Edit Modal */}
      {editing && (
        <div className="modal" role="dialog" aria-modal="true" onClick={() => setEditing(null)}>
          <form className="adm-auth-card" style={{ width: 'min(740px, 100%)', maxHeight: '92vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()} onSubmit={saveProduct}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontFamily: 'Sora, sans-serif', fontSize: 19 }}>{editing.id ? 'Edit Product' : 'Create New Product'}</h2>
              <button type="button" className="btn ghost sm" onClick={() => setEditing(null)}><X size={16} /></button>
            </div>

            {formErr && (
              <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger)', color: 'var(--danger)', padding: '9px 12px', borderRadius: 9, fontSize: 13, fontWeight: 600 }}>
                {formErr}
              </div>
            )}

            {/* 1. Basic Information */}
            <div className="adm-form-section">
              <h4><Package size={15} /> 1. Basic Information</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label className="adm-field">
                  Product Name *
                  <input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} required />
                </label>
                <label className="adm-field">
                  SKU *
                  <input value={editing.sku} onChange={e => setEditing({ ...editing, sku: e.target.value })} required />
                </label>
                <label className="adm-field">
                  URL Slug
                  <input value={editing.slug || ''} onChange={e => setEditing({ ...editing, slug: e.target.value })} placeholder="auto-generated-from-name" />
                </label>
                <label className="adm-field">
                  Brand / Manufacturer
                  <input value={editing.brand || ''} onChange={e => setEditing({ ...editing, brand: e.target.value })} />
                </label>
              </div>
            </div>

            {/* 2. Pricing Information */}
            <div className="adm-form-section">
              <h4><DollarSign size={15} /> 2. Pricing Information (NPR)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label className="adm-field">
                  Selling Price (Rs.) *
                  <input type="number" min="0" step="0.01" value={editing.price} onChange={e => setEditing({ ...editing, price: e.target.value })} required />
                </label>
                <label className="adm-field">
                  Compare-at / Old Price (Rs.)
                  <input type="number" min="0" step="0.01" value={editing.old_price} onChange={e => setEditing({ ...editing, old_price: e.target.value })} placeholder="Optional" />
                  <small>Leave blank unless product is on discount.</small>
                </label>
              </div>
            </div>

            {/* 3. Inventory Information */}
            <div className="adm-form-section">
              <h4><Warehouse size={15} /> 3. Inventory Information</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <label className="adm-field">
                  Stock Quantity *
                  <input type="number" min="0" value={editing.stock} onChange={e => setEditing({ ...editing, stock: e.target.value })} required />
                </label>
                <label className="adm-field">
                  Low-Stock Alert Threshold
                  <input type="number" min="0" value={editing.low_stock_threshold ?? 15} onChange={e => setEditing({ ...editing, low_stock_threshold: e.target.value })} />
                </label>
                <label className="adm-field">
                  Unit / Pack Size
                  <input value={editing.unit || ''} onChange={e => setEditing({ ...editing, unit: e.target.value })} placeholder="e.g. 1 L, 500 g" />
                </label>
              </div>
            </div>

            {/* 4. Product Images */}
            <div className="adm-form-section">
              <h4><ImageIcon size={15} /> 4. Product Images</h4>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="btn alt sm" style={{ cursor: 'pointer' }}>
                  Upload New Image
                  <input type="file" accept="image/*" hidden onChange={e => uploadProductImg(e.target.files?.[0])} />
                </label>
                <button type="button" className="btn alt sm" onClick={openMediaPicker}>Choose from Media Library</button>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {(editing.images || []).map((im, idx) => (
                  <div key={idx} style={{ position: 'relative', border: '1px solid var(--border)', borderRadius: 10, padding: 4, background: '#F5F4F1' }}>
                    <img src={im.url} alt="" style={{ width: 68, height: 68, objectFit: 'contain', display: 'block' }} />
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, images: editing.images.filter((_, j) => j !== idx) })}
                      style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 999, border: 0, background: 'var(--accent)', color: 'var(--accent-fg)', cursor: 'pointer', fontSize: 11 }}
                      aria-label="Remove image"
                    >×</button>
                  </div>
                ))}
                {(!editing.images || editing.images.length === 0) && (
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No images attached yet. Upload or pick from the media library.</span>
                )}
              </div>
            </div>

            {/* 5. Description & Specs */}
            <div className="adm-form-section">
              <h4><FileText size={15} /> 5. Product Description &amp; Specifications</h4>
              <label className="adm-field">
                Description
                <textarea rows="3" value={editing.description || ''} onChange={e => setEditing({ ...editing, description: e.target.value })} />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <label className="adm-field">Shelf Life<input value={editing.shelf_life || ''} onChange={e => setEditing({ ...editing, shelf_life: e.target.value })} /></label>
                <label className="adm-field">Origin<input value={editing.origin || ''} onChange={e => setEditing({ ...editing, origin: e.target.value })} /></label>
                <label className="adm-field">Storage<input value={editing.storage || ''} onChange={e => setEditing({ ...editing, storage: e.target.value })} /></label>
              </div>
            </div>

            {/* 6. Organization & Status */}
            <div className="adm-form-section">
              <h4><Tag size={15} /> 6. Organization &amp; Status</h4>
              <label className="adm-field">
                Category *
                <select value={editing.category_id} onChange={e => setEditing({ ...editing, category_id: Number(e.target.value) })} required>
                  <option value="">Select Category</option>
                  {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13.5, fontWeight: 600 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={editing.is_active} onChange={e => setEditing({ ...editing, is_active: e.target.checked })} /> Active on Storefront</label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={editing.is_featured} onChange={e => setEditing({ ...editing, is_featured: e.target.checked })} /> Featured</label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={editing.is_trending} onChange={e => setEditing({ ...editing, is_trending: e.target.checked })} /> Trending</label>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn alt sm" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn sm" disabled={saving}>{saving ? 'Saving...' : 'Save Product'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Media Picker Modal */}
      {mediaPickerOpen && (
        <div className="modal" role="dialog" aria-modal="true" onClick={() => setMediaPickerOpen(false)}>
          <div className="adm-auth-card" style={{ width: 'min(760px, 100%)', maxHeight: '85vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontFamily: 'Sora, sans-serif' }}>Select Image from Media Library</h3>
              <button type="button" className="btn ghost sm" onClick={() => setMediaPickerOpen(false)}><X size={16} /></button>
            </div>
            <div className="adm-media-grid">
              {mediaItems.slice(0, 60).map((m, idx) => (
                <div key={`${m.url}-${idx}`} className="adm-media-card" style={{ cursor: 'pointer' }} onClick={() => {
                  setEditing(prev => ({ ...prev, images: [...(prev.images || []), { url: m.url, alt: prev.name || m.alt }] }));
                  setMediaPickerOpen(false);
                }}>
                  <div className="adm-media-thumb" style={{ aspectRatio: '4/3' }}><img src={m.url} alt={m.alt} loading="lazy" /></div>
                  <div className="adm-media-body"><small style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.alt}</small></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDel)}
        title={confirmDel?.type === 'bulk' ? 'Delete Selected Products?' : 'Delete Product?'}
        message={confirmDel?.type === 'bulk'
          ? `Are you sure you want to delete ${selected.length} selected products? You can restore them later from Trash.`
          : `Are you sure you want to delete "${confirmDel?.name}"?`}
        confirmLabel="Continue"
        onConfirm={executeConfirmedDelete}
        onCancel={() => setConfirmDel(null)}
      />
    </>
  );
}
