import type { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { pool } from './db';

// Restrictive defaults for hosted demos. LOCAL_DEMO is only for loopback work.
export const hostedDemo = process.env.LOCAL_DEMO !== '1' || process.env.RESTRICTED_DEMO === '1';
export function requireConfiguredSecrets() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET === process.env.SETUP_SECRET) throw new Error('Use different SESSION_SECRET and SETUP_SECRET values');
  for (const key of ['SESSION_SECRET', 'SETUP_SECRET']) {
    const value = process.env[key] || '';
    if (value.length < 32 || /REPLACE|YOUR_|change-in-production|itsource-setup-2024/i.test(value)) {
      throw new Error(`${key} must be a private random value of at least 32 characters`);
    }
  }
}
export async function rejectKnownSeedPasswords() {
  if (!hostedDemo) return;
  const result = await pool.query('select password from users where status = $1', ['active']);
  for (const user of result.rows) {
    for (const password of ['admin123', 'user123']) {
      if (await bcrypt.compare(password, user.password)) {
        throw new Error('Known seed password found. Replace demo credentials before hosted startup.');
      }
    }
  }
}
export function staffOnly(req: Request, res: Response, next: NextFunction) {
  const s = req.session;
  if (!s?.userId) return res.status(401).json({ error: 'Authentication required' });
  if (s.tenantId || !(s.isSystemAdmin || ['admin', 'maintenance_manager'].includes(s.role || ''))) {
    return res.status(403).json({ error: 'IT staff access required' });
  }
  next();
}
export function storageEnabled(_req: Request, res: Response, next: NextFunction) {
  if (process.env.STORAGE_ENABLED !== '1') return res.status(503).json({ error: 'File storage is not enabled for this demo' });
  next();
}
