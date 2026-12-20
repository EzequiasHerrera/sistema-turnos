
import pg from 'pg';
import 'dotenv/config';

const { Pool } = pg;
pg.types.setTypeParser(1114, value => value);

const production = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
let connectionString = process.env.DATABASE_URL;
if (production) {
  const endpoint = new URL(connectionString);
  endpoint.searchParams.delete("ssl");
  endpoint.searchParams.delete("uselibpqcompat");
  endpoint.searchParams.set("sslmode", "verify-full");
  connectionString = endpoint.toString();
}

const pool = new Pool({
  connectionString,
});

export default pool;
