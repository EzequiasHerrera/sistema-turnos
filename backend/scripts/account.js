import pool from '../src/config/db.js';
import { hashPassword, usernamePattern } from '../src/security/password.js';

try {
  const admin = process.argv.includes("--admin");
  const username = process.argv[2]?.toLowerCase();
  if (!usernamePattern.test(username ?? '')) throw new Error('Uso: node scripts/account.js usuario (contraseña por stdin)');
  if (process.stdin.isTTY) throw new Error('Usá una entrada protegida y pasá el valor por stdin.');
  process.stdin.setEncoding('utf8');
  let password = '';
  for await (const chunk of process.stdin) {
    password += chunk;
    if (Buffer.byteLength(password) > 260) throw new Error('Contraseña demasiado larga.');
  }
  password = password.replace(/\r?\n$/, '');
  if ([...password].length < 8 || Buffer.byteLength(password) > 256) throw new Error('Usá al menos 8 caracteres y hasta 256 bytes.');
  const hash = await hashPassword(password);
  await pool.query(
    `WITH account AS (
       INSERT INTO app_accounts (username, password_hash, is_admin) VALUES ($1, $2, $3)
       ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, temporary_password_until = NULL,
         is_admin = app_accounts.is_admin OR EXCLUDED.is_admin,
         session_version = app_accounts.session_version + 1
       RETURNING id
     )
     DELETE FROM app_sessions WHERE account_id IN (SELECT id FROM account)`,
    [username, hash, admin]
  );
  console.log('Cuenta preparada y sesiones anteriores revocadas.');
} catch (error) {
  console.error(error.code ? 'Error en la base: ' + error.code : error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
