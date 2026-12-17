import DOMPurify from 'isomorphic-dompurify';

export function sanitizeHtml(input) {
  if (typeof input !== 'string') return '';
  return DOMPurify.sanitize(input, {
    ALLOWED_TAGS: ['b', 'strong', 'i', 'em', 'p', 'br', 'ul', 'li'],
    ALLOWED_ATTR: []
  }).trim();
}

export function parseBody(schema, body) {
  const res = schema.safeParse(body);
  if (!res.success) {
    const first = res.error.issues[0];
    return {
      ok: false,
      error: first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input'
    };
  }
  return { ok: true, data: res.data };
}
