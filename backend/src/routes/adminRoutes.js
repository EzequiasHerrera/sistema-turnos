import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import pool from '../config/db.js';
import { hashPassword, usernamePattern } from '../security/password.js';

const router = Router();
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validDate = (value) => {
  if (value === null) return true;
  if (typeof value !== 'string' || !/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

router.use((req, res, next) => {
  if (!req.account.is_admin) return res.sendStatus(403);
  next();
});

router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, username, suspended_at IS NOT NULL AS suspended,
       temporary_password_until IS NOT NULL AS pending_setup,
       last_paid_on::text, subscription_due_on::text
     FROM app_accounts WHERE NOT is_admin ORDER BY username`
  );
  res.json(rows);
});

router.post('/', async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  if (!usernamePattern.test(username)) return res.sendStatus(400);
  const temporaryPassword = randomBytes(24).toString('base64url');
  const passwordHash = await hashPassword(temporaryPassword);
  const result = await pool.query(
    `INSERT INTO app_accounts (username, password_hash, temporary_password_until)
     VALUES ($1, $2, now() + interval '48 hours')
     ON CONFLICT (username) DO NOTHING RETURNING username`,
    [username, passwordHash]
  );
  if (!result.rowCount) return res.sendStatus(409);
  res.status(201).json({ username, temporaryPassword });
});

router.put('/:id/subscription', async (req, res) => {
  const { lastPaidOn, dueOn } = req.body ?? {};
  if (!idPattern.test(req.params.id) || !validDate(lastPaidOn) || !validDate(dueOn) ||
      (lastPaidOn && dueOn && lastPaidOn > dueOn)) return res.sendStatus(400);
  const result = await pool.query(
    'UPDATE app_accounts SET last_paid_on = $2, subscription_due_on = $3 WHERE id = $1 AND NOT is_admin',
    [req.params.id, lastPaidOn, dueOn]
  );
  res.sendStatus(result.rowCount ? 204 : 404);
});

router.patch('/:id/status', async (req, res) => {
  const { suspended } = req.body ?? {};
  if (!idPattern.test(req.params.id) || typeof suspended !== 'boolean') return res.sendStatus(400);
  const { rows: [result] } = await pool.query(
    `WITH account AS (
       UPDATE app_accounts SET suspended_at = CASE WHEN $2 THEN now() ELSE NULL END,
         session_version = session_version + 1
       WHERE id = $1 AND NOT is_admin RETURNING id
     ), revoked AS (
       DELETE FROM app_sessions WHERE $2 AND account_id IN (SELECT id FROM account)
     )
     SELECT EXISTS (SELECT 1 FROM account) AS found`, [req.params.id, suspended]
  );
  res.sendStatus(result.found ? 204 : 404);
});

router.post('/:id/temporary-password', async (req, res) => {
  if (!idPattern.test(req.params.id)) return res.sendStatus(400);
  const temporaryPassword = randomBytes(24).toString('base64url');
  const passwordHash = await hashPassword(temporaryPassword);
  const { rows: [account] } = await pool.query(
    `WITH changed AS (
       UPDATE app_accounts SET password_hash = $2, temporary_password_until = now() + interval '48 hours',
         session_version = session_version + 1
       WHERE id = $1 AND NOT is_admin AND suspended_at IS NULL RETURNING id, username
     ), revoked AS (
       DELETE FROM app_sessions WHERE account_id IN (SELECT id FROM changed)
     )
     SELECT username FROM changed`, [req.params.id, passwordHash]
  );
  if (!account) return res.sendStatus(404);
  res.json({ username: account.username, temporaryPassword });
});

export default router;
