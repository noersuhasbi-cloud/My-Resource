/**
 * Lightweight PostgreSQL atomic parity smoke script.
 * - Exits 0 with SKIPPED_NO_DATABASE_URL when DATABASE_URL is not set.
 * - When DATABASE_URL is supplied, verifies dbMode === 'cloud_sql',
 *   runs a probe inside a transaction that forces rollback, and confirms
 *   zero phantom rows remain persisted.
 */
import process from 'node:process';

const dbUrl = String(process.env.DATABASE_URL || '').trim();
if (!dbUrl) {
  console.log('SKIPPED_NO_DATABASE_URL: Set DATABASE_URL to run Postgres atomic parity checks.');
  process.exit(0);
}

const baseUrl = String(process.env.E2E_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');

async function main() {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  if (!healthRes.ok) {
    throw new Error(`Health check failed with HTTP ${healthRes.status}`);
  }
  const health = await healthRes.json();
  if (health.dbMode !== 'cloud_sql') {
    throw new Error(`Expected dbMode='cloud_sql', got '${health.dbMode}'`);
  }

  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString: dbUrl });
  const client = await pool.connect();
  const probeKey = `parity-probe-${Date.now()}`;
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO sync_idempotency_log (client_mutation_id, entity_type, status, response_json, processed_at)
       VALUES ($1, 'PARITY_PROBE', 'PROCESSING', '{}'::jsonb, NOW())`,
      [probeKey]
    );
    await client.query('ROLLBACK');

    const check = await client.query(
      `SELECT 1 FROM sync_idempotency_log WHERE client_mutation_id = $1`,
      [probeKey]
    );
    if (check.rowCount !== 0) {
      throw new Error(`Rollback parity failed: probe row '${probeKey}' remained in sync_idempotency_log.`);
    }
    console.log('PASS: cloud_sql active and forced transaction rollback left zero phantom rows.');
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('FAIL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
