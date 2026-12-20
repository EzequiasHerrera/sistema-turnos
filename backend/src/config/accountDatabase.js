import pool from './db.js';

export function accountDatabase(accountId) {
  async function connect() {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE booking_tenant');
      await client.query("SELECT set_config('booking.account_id', $1, true)", [accountId]);
      return client;
    } catch (error) {
      client.release(error);
      throw error;
    }
  }

  return {
    connect,
    async query(sql, parameters) {
      const client = await connect();
      let failure;
      try {
        const result = await client.query(sql, parameters);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        failure = error;
        throw error;
      } finally {
        client.release(failure);
      }
    },
  };
}
