import { query, queryOne } from '../db.js';
import { hasPermission } from './permissions.js';
import { verifyAccessToken, verifyPassword, timingSafeEqualStr } from './crypto.js';

const IDLE_MS = 30 * 60 * 1000;
const ABSOLUTE_MS = 12 * 60 * 60 * 1000;

export function cookieOpts(maxAgeMs, httpOnly = true) {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly,
    secure: isProd,
    sameSite: 'strict',
    path: '/',
    maxAge: maxAgeMs
  };
}

export function ipAllowlistMiddleware(req, res, next) {
  const raw = (process.env.ADMIN_ALLOWED_IPS || '').trim();
  if (!raw) return next();
  const allowed = raw.split(',').map(s => s.trim()).filter(Boolean);
  if (!allowed.length) return next();
  const clientIp = req.ip || req.socket?.remoteAddress || '';
  if (!allowed.includes(clientIp)) {
    return res.status(404).json({ error: 'Not found' });
  }
  return next();
}

export function adminGateMiddleware(req, res, next) {
  if (process.env.ADMIN_GATE !== 'on') return next();
  if (req.path === '/gate' || req.path === '/gate/status') return next();
  const gateCookie = req.cookies?.ann_gate;
  if (!gateCookie) return res.status(404).json({ error: 'Not found' });
  try {
    const decoded = verifyAccessToken(gateCookie);
    if (decoded.purpose !== 'gate') return res.status(404).json({ error: 'Not found' });
    return next();
  } catch {
    return res.status(404).json({ error: 'Not found' });
  }
}

export function csrfProtect(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const cookieToken = req.cookies?.ann_csrf;
  const headerToken = req.get('x-csrf-token');
  if (!cookieToken || !headerToken || !timingSafeEqualStr(cookieToken, headerToken)) {
    return res.status(403).json({ error: 'Invalid CSRF token' });
  }
  return next();
}

export async function requireAdmin(req, res, next) {
  const token = req.cookies?.ann_access;
  if (!token) {
    // Return 404 (not 403) when unauthenticated so hidden admin routes do not reveal themselves
    return res.status(404).json({ error: 'Not found' });
  }

  try {
    const decoded = verifyAccessToken(token);
    if (decoded.purpose !== 'access' || !decoded.sub || !decoded.sid) {
      return res.status(404).json({ error: 'Not found' });
    }

    const session = await queryOne(
      `SELECT s.id, s.admin_id, s.last_active_at, s.expires_at, s.revoked_at, s.created_at,
              a.name, a.email, a.role, a.is_active, a.totp_enabled, a.must_change_password
       FROM admin_sessions s
       JOIN admins a ON a.id = s.admin_id
       WHERE s.id = ? AND s.admin_id = ?`,
      [decoded.sid, decoded.sub]
    );

    if (!session || session.revoked_at || !session.is_active) {
      return res.status(404).json({ error: 'Not found' });
    }

    const now = Date.now();
    const lastActive = new Date(session.last_active_at).getTime();
    const createdAt = new Date(session.created_at).getTime();
    const expiresAt = new Date(session.expires_at).getTime();

    if (now > expiresAt || now - lastActive > IDLE_MS || now - createdAt > ABSOLUTE_MS) {
      await query('UPDATE admin_sessions SET revoked_at = NOW() WHERE id = ?', [session.id]);
      return res.status(404).json({ error: 'Not found' });
    }

    await query('UPDATE admin_sessions SET last_active_at = NOW() WHERE id = ?', [session.id]);
    req.admin = {
      id: session.admin_id,
      sessionId: session.id,
      name: session.name,
      email: session.email,
      role: session.role,
      totpEnabled: Boolean(session.totp_enabled),
      mustChangePassword: Boolean(session.must_change_password)
    };
    return next();
  } catch {
    return res.status(404).json({ error: 'Not found' });
  }
}

export function requirePerm(permission) {
  return (req, res, next) => {
    if (!req.admin) return res.status(404).json({ error: 'Not found' });
    if (!hasPermission(req.admin.role, permission)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
    return next();
  };
}

export async function verifyReauth(adminId, password) {
  if (!password || typeof password !== 'string') return false;
  const admin = await queryOne('SELECT password_hash FROM admins WHERE id = ? AND is_active = 1', [adminId]);
  if (!admin) return false;
  return verifyPassword(admin.password_hash, password);
}
