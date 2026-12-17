import { ChevronLeft, ChevronRight, AlertTriangle, Inbox } from 'lucide-react';

export const rs = n => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

export function csvDownload(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function StatusBadge({ status, label }) {
  const tone = String(status || 'muted').toLowerCase();
  return <span className={`adm-pill ${tone}`}>{label || String(status || '').replace(/_/g, ' ')}</span>;
}

export function EmptyState({ icon: Icon = Inbox, title = 'No records found', subtitle = 'There is nothing to display yet.', action }) {
  return (
    <div className="adm-empty">
      <Icon size={32} strokeWidth={1.5} color="var(--text-muted)" />
      <strong style={{ fontSize: 15, color: 'var(--text)' }}>{title}</strong>
      <span style={{ fontSize: 13 }}>{subtitle}</span>
      {action}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }) {
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            {Array.from({ length: cols }).map((_, i) => (
              <th key={i}><div className="adm-skel" style={{ height: 12, width: 70 }} /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }).map((_, c) => (
                <td key={c}><div className="adm-skel" style={{ height: 16, width: c === 0 ? 150 : 80 }} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaginationBar({ page, totalPages, total, limit, onPage, onLimit, label = 'items' }) {
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  const pages = [];
  const winStart = Math.max(1, page - 2);
  const winEnd = Math.min(totalPages, page + 2);
  if (winStart > 1) pages.push(1);
  if (winStart > 2) pages.push('...');
  for (let p = winStart; p <= winEnd; p++) pages.push(p);
  if (winEnd < totalPages - 1) pages.push('...');
  if (winEnd < totalPages) pages.push(totalPages);

  return (
    <div className="adm-pagination">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span>
          Showing <strong>{start}–{end}</strong> of <strong>{total}</strong> {label}
        </span>
        {onLimit && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span>Per page:</span>
            <select
              className="adm-select"
              style={{ padding: '4px 8px' }}
              value={limit}
              onChange={e => onLimit(Number(e.target.value))}
              aria-label="Items per page"
            >
              {[10, 20, 25, 50, 100].map(n => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="adm-page-btns">
        <button type="button" className="adm-page-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft size={15} style={{ verticalAlign: '-2px' }} /> Prev
        </button>
        {pages.map((p, idx) =>
          p === '...' ? (
            <span key={`e-${idx}`} style={{ padding: '0 4px' }}>…</span>
          ) : (
            <button
              key={p}
              type="button"
              className={`adm-page-btn ${p === page ? 'on' : ''}`}
              onClick={() => onPage(p)}
              aria-current={p === page ? 'page' : undefined}
            >
              {p}
            </button>
          )
        )}
        <button type="button" className="adm-page-btn" disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Next page">
          Next <ChevronRight size={15} style={{ verticalAlign: '-2px' }} />
        </button>
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger = true, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onCancel}>
      <div className="adm-auth-card" style={{ width: 'min(420px, 100%)' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className={`adm-kpi-ico ${danger ? 'brand' : 'amber'}`}>
            <AlertTriangle size={18} />
          </span>
          <h3 style={{ margin: 0, fontFamily: 'Sora, sans-serif', fontSize: 17 }}>{title}</h3>
        </div>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>{message}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
          <button type="button" className="btn alt sm" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn sm" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
