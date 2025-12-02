// check-db.cjs
const { Client } = require('pg');

async function run() {
  const conn = process.env.DATABASE_URL;
  if (!conn) {
    console.error('Set DATABASE_URL environment variable first.');
    process.exit(1);
  }

  console.log('DATABASE_URL (masked):', conn.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:***@'));

  const client = new Client({
    connectionString: conn,
    ssl: { rejectUnauthorized: false } // Neon requires sslmode=require
  });

  await client.connect();

  const info = await client.query(`SELECT current_database() AS db, current_schema() AS schema, session_user;`);
  console.log('db info:', info.rows);

  const tables = await client.query(`
    SELECT schemaname, tablename
    FROM pg_catalog.pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename;
  `);
  console.log('public tables:', tables.rows);

  await client.end();
}
run().catch(err => { console.error(err); process.exit(1); });
