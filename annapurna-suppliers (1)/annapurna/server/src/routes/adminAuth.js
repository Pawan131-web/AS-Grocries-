import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import {
  getDummyHash,
  hashPassword,
  verifyPassword,
  validateStrongPassword,
  sha256,
  randomToken,
  timingSafeEqualStr,
  encryptSecret,
  decryptSecret,
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken
} from '../security/crypto.js';
import { generateTotpSetup, verifyTotpCode } from '../security/totp.js';
import { writeAudit } from '../security/audit.js';
import { parseBody } from '../security/validate.js';
import { cookieOpts, requireAdmin, csrfProtect } from '../security/auth.js';

const router = express.Router();

const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes.' }
});

const loginEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: req => `${req.ip}:${String(req.body?.email || '').toLowerCase()}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts for this account. Please wait 15 minutes.' }
});

const loginSchema = z.object({
  email: z.string().trim().email().max(190),
  password: z.string().min(1).max(128)
}).strict();

const totpSchema = z.object({
  code: z.string().trim().min(6).max(20)
}).strict();

const gateSchema = z.object({
  secret: z.string().min(1).max(200)
}).strict();

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128)
}).strict();

const resetConsumeSchema = z.object({
  newPassword: z.string().min(12).max(128)
}).strict();

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function createSessionCookies(res, req, admin) {
  const refreshRaw = randomToken(32);
  const refreshJwt = signRefreshToken({ sub: admin.id, tok: refreshRaw });
  const refreshHash = sha256(refreshRaw);
  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);
  const device = String(req.get('user-agent') || 'Browser').slice(0, 250);
  const ip = req.ip || req.socket?.remoteAddress || '';

  const sessRes = await query(
    `INSERT INTO admin_sessions (admin_id, refresh_token_hash, device, ip, last_active_at, expires_at)
     VALUES (?, ?, ?, ?, NOW(), ?)`,
    [admin.id, refreshHash, device, ip, expiresAt]
  );

  const accessJwt = signAccessToken({ sub: admin.id, sid: sessRes.insertId, role: admin.role, purpose: 'access' });
  const csrfToken = randomToken(24);

  res.cookie('ann_access', accessJwt, cookieOpts(15 * 60 * 1000, true));
  res.cookie('ann_refresh', refreshJwt, cookieOpts(12 * 60 * 60 * 1000, true));
  res.cookie('ann_csrf', csrfToken, cookieOpts(12 * 60 * 60 * 1000, false));
  return csrfToken;
}

function clearAuthCookies(res) {
  res.clearCookie('ann_access', { path: '/' });
  res.clearCookie('ann_refresh', { path: '/' });
  res.clearCookie('ann_csrf', { path: '/' });
  res.clearCookie('ann_preauth', { path: '/' });
}

router.get('/gate/status', (req, res) => {
  const required = process.env.ADMIN_GATE === 'on';
  if (!required) return res.json({ required: false, unlocked: true });
  const token = req.cookies?.ann_gate;
  if (!token) return res.json({ required: true, unlocked: false });
  try {
    const d = verifyAccessToken(token);
    return res.json({ required: true, unlocked: d.purpose === 'gate' });
  } catch {
    return res.json({ required: true, unlocked: false });
  }
});

router.post('/gate', loginIpLimiter, (req, res) => {
  const parsed = parseBody(gateSchema, req.body);
  if (!parsed.ok) return res.status(400).json({ error: parsed.error });
  const expected = process.env.ADMIN_GATE_SECRET || '';
  if (!expected || !timingSafeEqualStr(parsed.data.secret, expected)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const gateJwt = signAccessToken({ purpose: 'gate' });
  res.cookie('ann_gate', gateJwt, cookieOpts(10 * 60 * 1000, true));
  return res.json({ unlocked: true });
});

router.post('/login', loginIpLimiter, loginEmailLimiter, async (req, res, next) => {
  try {
    const parsed = parseBody(loginSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: 'Invalid email or password' });

    const email = parsed.data.email.toLowerCase();
    const password = parsed.data.password;

    const admin = await queryOne('SELECT * FROM admins WHERE email = ?', [email]);
    if (!admin) {
      // Constant-time mitigation against user enumeration
      await verifyPassword(await getDummyHash(), password);
      await sleep(120);
      await writeAudit({ action: 'login_failed', entity: 'admin', after: { email, reason: 'unknown_email' }, req });
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!admin.is_active) {
      await sleep(120);
      await writeAudit({ adminId: admin.id, action: 'login_failed', entity: 'admin', entityId: admin.id, after: { reason: 'inactive' }, req });
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (admin.locked_until && new Date(admin.locked_until).getTime() > Date.now()) {
      await writeAudit({ adminId: admin.id, action: 'login_blocked_locked', entity: 'admin', entityId: admin.id, req });
      return res.status(423).json({ error: 'Account temporarily locked due to failed attempts. Try again in 15 minutes.' });
    }

    const ok = await verifyPassword(admin.password_hash, password);
    if (!ok) {
      const nextFails = (admin.failed_attempts || 0) + 1;
      const lockUntil = nextFails >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await query(
        'UPDATE admins SET failed_attempts = ?, locked_until = ? WHERE id = ?',
        [nextFails, lockUntil, admin.id]
      );
      await writeAudit({
        adminId: admin.id,
        action: 'login_failed',
        entity: 'admin',
        entityId: admin.id,
        after: { attempts: nextFails, locked: Boolean(lockUntil) },
        req
      });
      await sleep(120);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    await query('UPDATE admins SET failed_attempts = 0, locked_until = NULL WHERE id = ?', [admin.id]);

    if (admin.totp_enabled) {
      const preAuth = signAccessToken({ sub: admin.id, purpose: 'preauth' });
      res.cookie('ann_preauth', preAuth, cookieOpts(5 * 60 * 1000, true));
      return res.json({ requires2FA: true });
    }

    // First-time login without 2FA yet: create session and force TOTP setup
    const csrfToken = await createSessionCookies(res, req, admin);
    await query('UPDATE admins SET last_login_at = NOW(), last_login_ip = ? WHERE id = ?', [req.ip || '', admin.id]);
    await writeAudit({ adminId: admin.id, action: 'login_success', entity: 'admin', entityId: admin.id, after: { requires2FASetup: true }, req });

    return res.json({
      requires2FASetup: true,
      csrfToken,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        totpEnabled: false,
        mustChangePassword: Boolean(admin.must_change_password)
      }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/2fa/verify', loginIpLimiter, async (req, res, next) => {
  try {
    const preAuth = req.cookies?.ann_preauth;
    if (!preAuth) return res.status(401).json({ error: 'Session expired. Please log in again.' });

    let decoded;
    try {
      decoded = verifyAccessToken(preAuth);
    } catch {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    if (decoded.purpose !== 'preauth' || !decoded.sub) {
      return res.status(401).json({ error: 'Invalid verification state.' });
    }

    const parsed = parseBody(totpSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: 'Enter a valid 6-digit code or backup code.' });

    const admin = await queryOne('SELECT * FROM admins WHERE id = ? AND is_active = 1', [decoded.sub]);
    if (!admin || !admin.totp_enabled || !admin.totp_secret_encrypted) {
      return res.status(401).json({ error: 'Invalid verification state.' });
    }

    const secret = decryptSecret(admin.totp_secret_encrypted);
    let verified = verifyTotpCode(secret, parsed.data.code);

    if (!verified && admin.totp_backup_codes_hash) {
      const codeHash = sha256(parsed.data.code.toUpperCase());
      const hashes = JSON.parse(admin.totp_backup_codes_hash);
      const idx = hashes.indexOf(codeHash);
      if (idx !== -1) {
        verified = true;
        hashes.splice(idx, 1);
        await query('UPDATE admins SET totp_backup_codes_hash = ? WHERE id = ?', [JSON.stringify(hashes), admin.id]);
      }
    }

    if (!verified) {
      await writeAudit({ adminId: admin.id, action: '2fa_failed', entity: 'admin', entityId: admin.id, req });
      return res.status(401).json({ error: 'Invalid authentication code.' });
    }

    res.clearCookie('ann_preauth', { path: '/' });
    const csrfToken = await createSessionCookies(res, req, admin);
    await query('UPDATE admins SET last_login_at = NOW(), last_login_ip = ? WHERE id = ?', [req.ip || '', admin.id]);
    await writeAudit({ adminId: admin.id, action: 'login_success', entity: 'admin', entityId: admin.id, req });

    return res.json({
      csrfToken,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        totpEnabled: true,
        mustChangePassword: Boolean(admin.must_change_password)
      }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/2fa/setup', requireAdmin, csrfProtect, async (req, res, next) => {
  try {
    const setup = await generateTotpSetup(req.admin.email);
    const enc = encryptSecret(setup.secret);
    await query(
      'UPDATE admins SET totp_secret_encrypted = ?, totp_backup_codes_hash = ? WHERE id = ?',
      [enc, JSON.stringify(setup.backupHashes), req.admin.id]
    );
    res.json({ qrDataUrl: setup.qrDataUrl, manualKey: setup.secret, backupCodes: setup.backupCodes });
  } catch (err) {
    next(err);
  }
});

router.post('/2fa/enable', requireAdmin, csrfProtect, async (req, res, next) => {
  try {
    const parsed = parseBody(totpSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: 'Enter the 6-digit code from your authenticator app.' });

    const admin = await queryOne('SELECT totp_secret_encrypted FROM admins WHERE id = ?', [req.admin.id]);
    if (!admin || !admin.totp_secret_encrypted) {
      return res.status(400).json({ error: 'Start 2FA setup first.' });
    }
    const secret = decryptSecret(admin.totp_secret_encrypted);
    if (!verifyTotpCode(secret, parsed.data.code)) {
      return res.status(400).json({ error: 'Incorrect 6-digit code.' });
    }

    await query('UPDATE admins SET totp_enabled = 1 WHERE id = ?', [req.admin.id]);
    await writeAudit({ adminId: req.admin.id, action: '2fa_enabled', entity: 'admin', entityId: req.admin.id, req });
    res.json({ totpEnabled: true });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const refreshJwt = req.cookies?.ann_refresh;
    if (!refreshJwt) return res.status(404).json({ error: 'Not found' });

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshJwt);
    } catch {
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Session expired' });
    }

    const tokenHash = sha256(decoded.tok);
    const session = await queryOne(
      `SELECT s.*, a.role, a.is_active
       FROM admin_sessions s
       JOIN admins a ON a.id = s.admin_id
       WHERE s.refresh_token_hash = ? AND s.admin_id = ?`,
      [tokenHash, decoded.sub]
    );

    if (!session || session.revoked_at || !session.is_active || new Date(session.expires_at).getTime() < Date.now()) {
      // Possible token reuse: revoke all sessions for this admin
      if (decoded?.sub) {
        await query('UPDATE admin_sessions SET revoked_at = NOW() WHERE admin_id = ?', [decoded.sub]);
      }
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Session expired' });
    }

    const nextRaw = randomToken(32);
    const nextJwt = signRefreshToken({ sub: session.admin_id, tok: nextRaw });
    await query(
      'UPDATE admin_sessions SET refresh_token_hash = ?, last_active_at = NOW() WHERE id = ?',
      [sha256(nextRaw), session.id]
    );

    const accessJwt = signAccessToken({ sub: session.admin_id, sid: session.id, role: session.role, purpose: 'access' });
    const csrfToken = randomToken(24);
    res.cookie('ann_access', accessJwt, cookieOpts(15 * 60 * 1000, true));
    res.cookie('ann_refresh', nextJwt, cookieOpts(12 * 60 * 60 * 1000, true));
    res.cookie('ann_csrf', csrfToken, cookieOpts(12 * 60 * 60 * 1000, false));
    return res.json({ ok: true, csrfToken });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireAdmin, csrfProtect, async (req, res, next) => {
  try {
    await query('UPDATE admin_sessions SET revoked_at = NOW() WHERE id = ?', [req.admin.sessionId]);
    await writeAudit({ adminId: req.admin.id, action: 'logout', entity: 'admin', entityId: req.admin.id, req });
    clearAuthCookies(res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/logout-all', requireAdmin, csrfProtect, async (req, res, next) => {
  try {
    await query('UPDATE admin_sessions SET revoked_at = NOW() WHERE admin_id = ?', [req.admin.id]);
    await writeAudit({ adminId: req.admin.id, action: 'logout_all_devices', entity: 'admin', entityId: req.admin.id, req });
    clearAuthCookies(res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAdmin, csrfProtect, async (req, res, next) => {
  try {
    const parsed = parseBody(changePasswordSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    const admin = await queryOne('SELECT password_hash FROM admins WHERE id = ?', [req.admin.id]);
    if (!admin || !(await verifyPassword(admin.password_hash, parsed.data.currentPassword))) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const weakErr = validateStrongPassword(parsed.data.newPassword);
    if (weakErr) return res.status(400).json({ error: weakErr });

    const newHash = await hashPassword(parsed.data.newPassword);
    await query('UPDATE admins SET password_hash = ?, must_change_password = 0 WHERE id = ?', [newHash, req.admin.id]);
    await query('UPDATE admin_sessions SET revoked_at = NOW() WHERE admin_id = ?', [req.admin.id]);
    await writeAudit({ adminId: req.admin.id, action: 'password_changed', entity: 'admin', entityId: req.admin.id, req });
    clearAuthCookies(res);
    res.json({ ok: true, message: 'Password updated. Please log in again.' });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password/:token', loginIpLimiter, async (req, res, next) => {
  try {
    const parsed = parseBody(resetConsumeSchema, req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    const weakErr = validateStrongPassword(parsed.data.newPassword);
    if (weakErr) return res.status(400).json({ error: weakErr });

    const tokenHash = sha256(req.params.token);
    const row = await queryOne(
      'SELECT * FROM admin_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()',
      [tokenHash]
    );
    if (!row) return res.status(400).json({ error: 'Reset link is invalid or expired.' });

    const newHash = await hashPassword(parsed.data.newPassword);
    await query('UPDATE admins SET password_hash = ?, must_change_password = 0 WHERE id = ?', [newHash, row.admin_id]);
    await query('UPDATE admin_reset_tokens SET used_at = NOW() WHERE id = ?', [row.id]);
    await query('UPDATE admin_sessions SET revoked_at = NOW() WHERE admin_id = ?', [row.admin_id]);
    await writeAudit({ adminId: row.admin_id, action: 'password_reset_consumed', entity: 'admin', entityId: row.admin_id, req });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAdmin, (req, res) => {
  const csrfToken = req.cookies?.ann_csrf || '';
  res.json({ admin: req.admin, csrfToken });
});

export default router;
