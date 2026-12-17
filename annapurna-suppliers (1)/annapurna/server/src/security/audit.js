import { query } from '../db.js';

export async function writeAudit({ adminId = null, action, entity, entityId = null, before = null, after = null, req }) {
  try {
    const ip = req ? (req.ip || req.socket?.remoteAddress || '') : '';
    const ua = req ? String(req.get('user-agent') || '').slice(0, 250) : '';
    await query(
      `INSERT INTO audit_logs (admin_id, action, entity, entity_id, before_json, after_json, ip, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        adminId,
        action,
        entity,
        entityId !== null ? String(entityId) : null,
        before !== null ? JSON.stringify(before) : null,
        after !== null ? JSON.stringify(after) : null,
        ip,
        ua
      ]
    );
  } catch (err) {
    console.error('Audit log insert failed:', err.message);
  }
}
