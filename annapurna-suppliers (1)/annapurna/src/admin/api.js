export const ADMIN_API_PREFIX = import.meta.env.VITE_ADMIN_API_PREFIX || '/api/ctrl-k9m4x7q2p8v1';

function getCookie(name) {
  const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
}

export async function adminFetch(path, opts = {}) {
  const method = (opts.method || 'GET').toUpperCase();
  const headers = { ...(opts.headers || {}) };
  const isForm = opts.body instanceof FormData;
  if (!isForm && opts.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['X-CSRF-Token'] = getCookie('ann_csrf') || '';
  }

  let res = await fetch(`${ADMIN_API_PREFIX}${path}`, {
    ...opts,
    method,
    headers,
    credentials: 'include',
    body: isForm ? opts.body : opts.body !== undefined ? JSON.stringify(opts.body) : undefined
  });

  if (res.status === 401 && path !== '/refresh' && path !== '/login') {
    const ref = await fetch(`${ADMIN_API_PREFIX}/refresh`, { method: 'POST', credentials: 'include' });
    if (ref.ok) {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        headers['X-CSRF-Token'] = getCookie('ann_csrf') || '';
      }
      res = await fetch(`${ADMIN_API_PREFIX}${path}`, {
        ...opts,
        method,
        headers,
        credentials: 'include',
        body: isForm ? opts.body : opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
    }
  }

  const ct = res.headers.get('content-type') || '';
  if (ct.includes('text/csv')) {
    const text = await res.text();
    if (!res.ok) throw new Error(text || 'Request failed');
    return text;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
