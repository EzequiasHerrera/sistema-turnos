import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import pool from '../config/db.js';
import { accountDatabase } from '../config/accountDatabase.js';
import { hashPassword, matchesPassword, usernamePattern } from '../security/password.js';

import adminRoutes from './adminRoutes.js';

const router = Router();
const production = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
const cookieName = production ? '__Host-booking_session' : 'booking_session';
const cookieOptions = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
const hour = 60 * 60 * 1000;
const digest = (value) => createHash('sha256').update(value).digest('hex');
const tokenFrom = (req) => req.headers.cookie?.split(';').map((item) => item.trim())
  .find((item) => item.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
const time = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const validSchedule = (schedule) => schedule === null || (Array.isArray(schedule) && schedule.length === 7 &&
  schedule.every((day) => day === null || (day && typeof day.start === 'string' && typeof day.end === 'string' &&
    time.test(day.start) && time.test(day.end) && day.start < day.end)));

async function profile(account) {
  const subscription = { lastPaidOn: account.last_paid_on ?? null, dueOn: account.subscription_due_on ?? null };
  if (account.temporary_password_until) return { mustChangePassword: true, username: account.username };
  const { rows } = await accountDatabase(account.id).query(
    'SELECT phase AS id, name FROM appointment_phases ORDER BY created_at, phase'
  );
  return { username: account.username, accent: account.accent, accentText: account.accent_text, avatar: account.avatar, workHours: account.work_hours, phases: rows, isAdmin: account.is_admin, subscription };
}

async function requireSession(req, res, next) {
  const token = tokenFrom(req);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return res.sendStatus(401);
  const tokenHash = digest(token);
  const { rows: [account] } = await pool.query(
    `SELECT account.id, account.username, account.accent, account.accent_text, account.avatar, account.work_hours,
       account.is_admin, account.temporary_password_until, account.last_paid_on::text, account.subscription_due_on::text
     FROM app_sessions session JOIN app_accounts account ON account.id = session.account_id
     WHERE session.token_hash = $1 AND session.session_version = account.session_version AND session.expires_at > now() AND account.password_hash IS NOT NULL AND account.suspended_at IS NULL
       AND (account.temporary_password_until IS NULL OR account.temporary_password_until > now())`,
    [tokenHash]
  );
  if (!account) return res.sendStatus(401);
  req.account = account;
  req.tokenHash = tokenHash;
  req.db = accountDatabase(account.id);
  next();
}

export function requireActiveAccount(req, res, next) {
  if (req.account.temporary_password_until) return res.sendStatus(403);
  next();
}

export const requireAccount = [requireSession, requireActiveAccount];

async function consumeLoginAttempt(bucket, limit) {
  const { rows: [result] } = await pool.query(
    `INSERT INTO app_login_limits VALUES ($1, now() + interval '15 minutes', 1)
     ON CONFLICT (bucket) DO UPDATE SET
       attempts = CASE WHEN app_login_limits.expires_at <= now() THEN 1 ELSE app_login_limits.attempts + 1 END,
       expires_at = CASE WHEN app_login_limits.expires_at <= now() THEN EXCLUDED.expires_at ELSE app_login_limits.expires_at END
     RETURNING attempts`, [digest(bucket)]
  );
  return result.attempts <= limit;
}

router.post('/login', async (req, res) => {
  const { username, password, remember } = req.body ?? {};
  const login = typeof username === 'string' ? username.trim().toLowerCase() : '';
  if (!usernamePattern.test(login) || typeof password !== 'string' || Buffer.byteLength(password) > 256 || password.length < 1) {
    return res.sendStatus(401);
  }

  const ip = process.env.VERCEL === '1' ? (req.get('x-vercel-forwarded-for') ?? req.ip) : req.ip;
  if (!await consumeLoginAttempt('ip:' + ip, 20) || !await consumeLoginAttempt('account:' + login, 8)) {
    return res.sendStatus(429);
  }

  const { rows: [account] } = await pool.query('SELECT * FROM app_accounts WHERE username = $1', [login]);
  if (!await matchesPassword(password, account?.password_hash) || account?.suspended_at ||
      (account?.temporary_password_until && account.temporary_password_until <= new Date())) return res.sendStatus(401);

  const lifetime = remember === true ? 30 * 24 * hour : 12 * hour;
  const token = randomBytes(32).toString('hex');
  const previous = tokenFrom(req);
  const inserted = await pool.query(
    `WITH revoked AS (DELETE FROM app_sessions WHERE token_hash = $4)
     INSERT INTO app_sessions (token_hash, account_id, expires_at, session_version)
     SELECT $1, id, $3, session_version FROM app_accounts
     WHERE id = $2 AND password_hash = $5 AND suspended_at IS NULL
       AND (temporary_password_until IS NULL OR temporary_password_until > now())`,
    [digest(token), account.id, new Date(Date.now() + lifetime), previous ? digest(previous) : null, account.password_hash]
  );
  if (!inserted.rowCount) return res.sendStatus(401);
  res.cookie(cookieName, token, { ...cookieOptions, ...(remember === true && { maxAge: lifetime }) });
  res.status(204).end();
});

router.use(requireSession);
router.get('/me', async (req, res) => res.json(await profile(req.account)));
router.post('/logout', async (req, res) => {
  await pool.query('DELETE FROM app_sessions WHERE token_hash = $1', [req.tokenHash]);
  res.clearCookie(cookieName, cookieOptions).status(204).end();
});

router.post('/password', async (req, res) => {
  const { password } = req.body ?? {};
  if (!req.account.temporary_password_until || typeof password !== 'string' ||
      [...password].length < 8 || Buffer.byteLength(password) > 256) return res.sendStatus(400);
  const { rows: [current] } = await pool.query('SELECT password_hash FROM app_accounts WHERE id = $1', [req.account.id]);
  if (await matchesPassword(password, current?.password_hash)) return res.sendStatus(400);
  const passwordHash = await hashPassword(password);
  const { rows: [result] } = await pool.query(
    `WITH changed AS (
       UPDATE app_accounts SET password_hash = $2, temporary_password_until = NULL,
           session_version = session_version + 1
       WHERE id = $1 AND password_hash = $3 AND suspended_at IS NULL
         AND temporary_password_until > now()
         AND EXISTS (SELECT 1 FROM app_sessions WHERE token_hash = $4 AND expires_at > now() AND session_version = app_accounts.session_version)
       RETURNING id
     ), revoked AS (
       DELETE FROM app_sessions WHERE account_id IN (SELECT id FROM changed)
     )
     SELECT EXISTS (SELECT 1 FROM changed) AS found`,
    [req.account.id, passwordHash, current.password_hash, req.tokenHash]
  );
  if (!result.found) return res.sendStatus(401);
  res.clearCookie(cookieName, cookieOptions).status(204).end();
});

router.use(requireActiveAccount);
router.use('/admin', adminRoutes);

router.put('/settings', async (req, res) => {
  const { accent, accentText, avatar, workHours } = req.body ?? {};
  if ((accentText !== undefined && !['auto', 'light', 'dark'].includes(accentText)) ||
      typeof accent !== 'string' || !/^#[a-f0-9]{6}$/i.test(accent) || !validSchedule(workHours) ||
      !(avatar === null || (typeof avatar === 'string' && avatar.length <= 360000 &&
        /^data:image\/jpeg;base64,\/9j\/[a-z0-9+/]+={0,2}$/i.test(avatar)))) {
    return res.sendStatus(400);
  }

  const { rows: [account] } = await pool.query(
    `WITH locked AS (SELECT pg_advisory_xact_lock(80231, hashtext($1::uuid::text)))
     UPDATE app_accounts SET accent = $2, avatar = $3, work_hours = $4::jsonb,
       accent_text = COALESCE($5::text, accent_text)
     FROM locked WHERE id = $1 RETURNING id, username, accent, accent_text, avatar, work_hours, is_admin, last_paid_on::text, subscription_due_on::text`,
    [req.account.id, accent, avatar, JSON.stringify(workHours), accentText ?? null]
  );
  res.json(await profile(account));
});

router.post('/phases', async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 80) return res.sendStatus(400);
  await req.db.query('INSERT INTO appointment_phases (name) VALUES ($1)', [name]);
  res.status(201).json(await profile(req.account));
});

export default router;
