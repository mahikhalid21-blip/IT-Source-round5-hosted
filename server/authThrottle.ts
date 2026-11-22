import type { Store } from 'express-rate-limit';
import { createHmac } from 'node:crypto';
import { pool } from './db';

function keyFor(scope: string, value: string) {
  return scope + ':' + createHmac('sha256', process.env.SESSION_SECRET!).update(value).digest('hex');
}
async function increment(key: string, milliseconds: number) {
  const { rows } = await pool.query(`INSERT INTO auth_throttle(key,hits,reset_at)
    VALUES($1,1,now()+($2::double precision * interval '1 millisecond'))
    ON CONFLICT(key) DO UPDATE SET
    hits=CASE WHEN auth_throttle.reset_at<=now() THEN 1 ELSE auth_throttle.hits+1 END,
    reset_at=CASE WHEN auth_throttle.reset_at<=now() THEN EXCLUDED.reset_at ELSE auth_throttle.reset_at END
    RETURNING hits,reset_at`, [key,milliseconds]);
  return { totalHits: Number(rows[0].hits), resetTime: new Date(rows[0].reset_at) };
}
export class PostgresRateLimitStore implements Store {
  localKeys = false;
  private windowMs = 900000;
  constructor(public prefix: string) {}
  init(options: { windowMs: number }) { this.windowMs = options.windowMs; }
  async increment(key: string) { return increment(keyFor(this.prefix,key),this.windowMs); }
  async decrement(key: string) { await pool.query('UPDATE auth_throttle SET hits=greatest(0,hits-1) WHERE key=$1',[keyFor(this.prefix,key)]); }
  async resetKey(key: string) { await pool.query('DELETE FROM auth_throttle WHERE key=$1',[keyFor(this.prefix,key)]); }
}
export async function isAccountLocked(username: string) {
  const r = await pool.query('SELECT hits FROM auth_throttle WHERE key=$1 AND reset_at>now()',[keyFor('account',username.toLowerCase())]);
  return Number(r.rows[0]?.hits || 0) >= 5;
}
export async function recordFailedAttempt(username: string) { await increment(keyFor('account',username.toLowerCase()),900000); }
export async function clearFailedAttempts(username: string) { await pool.query('DELETE FROM auth_throttle WHERE key=$1',[keyFor('account',username.toLowerCase())]); }
