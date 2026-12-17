import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';

const COMMON_WEAK_PASSWORDS = new Set([
  'password1234', 'password12345', '123456789012', 'qwerty123456',
  'annapurna123', 'annapurna2026', 'admin1234567', 'changeme1234',
  'letmein12345', 'welcome12345'
]);

// Pre-computed dummy argon2id hash for constant-time missing-user login checks
let dummyHashPromise = null;
export function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = argon2.hash('DummyConstantTimeCheck!9876', {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1
    });
  }
  return dummyHashPromise;
}

export async function hashPassword(password) {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1
  });
}

export async function verifyPassword(hash, password) {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function validateStrongPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return 'Password must be between 12 and 128 characters.';
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    return 'Password must include uppercase, lowercase, and at least one number or symbol.';
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return 'This password is too common or compromised. Choose a unique passphrase.';
  }
  return null;
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getTotpKey() {
  const raw = process.env.TOTP_ENC_KEY || '';
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
  return crypto.createHash('sha256').update(raw || 'dev-fallback-key').digest();
}

export function encryptSecret(plaintext) {
  const key = getTotpKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decryptSecret(payload) {
  const parts = String(payload || '').split(':');
  if (parts.length !== 3) throw new Error('Invalid encrypted secret');
  const key = getTotpKey();
  const iv = Buffer.from(parts[0], 'hex');
  const tag = Buffer.from(parts[1], 'hex');
  const enc = Buffer.from(parts[2], 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
}

function accessSecret() {
  return process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-env';
}

function refreshSecret() {
  return process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-env';
}

export function signAccessToken(payload) {
  return jwt.sign(payload, accessSecret(), { expiresIn: '15m' });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, accessSecret());
}

export function signRefreshToken(payload) {
  return jwt.sign(payload, refreshSecret(), { expiresIn: '12h' });
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, refreshSecret());
}
