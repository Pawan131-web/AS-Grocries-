import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { randomToken, sha256 } from './crypto.js';

authenticator.options = { window: 1 };

export async function generateTotpSetup(email) {
  const secret = authenticator.generateSecret();
  const otpauth = authenticator.keyuri(email, 'Annapurna Suppliers Admin', secret);
  const qrDataUrl = await QRCode.toDataURL(otpauth);
  const backupCodes = Array.from({ length: 8 }, () => randomToken(4).toUpperCase());
  const backupHashes = backupCodes.map(c => sha256(c));
  return { secret, qrDataUrl, backupCodes, backupHashes };
}

export function verifyTotpCode(secret, code) {
  const clean = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  return authenticator.check(clean, secret);
}
