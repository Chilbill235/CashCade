import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { loadEnv } from './env.mjs';

loadEnv();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is missing. Copy .env.example to .env and add your Neon pooled connection string.');
  process.exit(1);
}

const sql = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8').replace(/^\uFEFF/, '');
const client = new Client({
  connectionString,
  ssl: connectionString.includes('sslmode=require') || connectionString.includes('neon.tech')
    ? { rejectUnauthorized: false }
    : undefined,
});

// Run statement-by-statement: a single failing statement in one big query gives
// no clue which line broke, and Postgres aborts the rest of the batch.
const statements = sql
  .split(';')
  .map((statement) => statement.trim())
  .filter(Boolean);

try {
  await client.connect();
  console.log(`→ applying db/schema.sql (${statements.length} statements)`);
  let applied = 0;
  for (const statement of statements) {
    try {
      await client.query(statement);
      applied++;
    } catch (error) {
      const preview = statement.replace(/\s+/g, ' ').slice(0, 120);
      throw new Error(`${error.message}\n  in: ${preview}`);
    }
  }
  console.log(`✓ schema applied — ${applied}/${statements.length} statements (idempotent, safe to re-run)`);
} catch (error) {
  console.error('✗ schema push failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
