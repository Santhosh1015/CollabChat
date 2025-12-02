// create-users.cjs
const { Client } = require('pg');

async function run() {
  const conn = process.env.DATABASE_URL;
  if (!conn) {
    console.error('Set DATABASE_URL environment variable first.');
    process.exit(1);
  }

  const client = new Client({
    connectionString: conn,
    ssl: { rejectUnauthorized: false }
  });

  await client.connect();

  // table includes both password and password_hash to cover either expectation
  const sql = `
  CREATE TABLE IF NOT EXISTS public.users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password TEXT,
    password_hash TEXT,
    name TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
  );
  `;

  await client.query(sql);
  console.log('users table created (if not existed).');

  const tables = await client.query(`
    SELECT schemaname, tablename
    FROM pg_catalog.pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename;
  `);
  console.log('public tables now:', tables.rows);

  await client.end();
}

run().catch(err => { console.error(err); process.exit(1); });
