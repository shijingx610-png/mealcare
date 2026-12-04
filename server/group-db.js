import pg from 'pg';

const schema = `
  CREATE TABLE IF NOT EXISTS mc_accounts (
    id text PRIMARY KEY,
    role text NOT NULL CHECK (role IN ('coach','member')),
    access_hash text UNIQUE,
    active boolean NOT NULL DEFAULT true,
    share_alias text
  );
  CREATE TABLE IF NOT EXISTS mc_records (
    account_id text PRIMARY KEY REFERENCES mc_accounts(id),
    data jsonb NOT NULL,
    version integer NOT NULL DEFAULT 0,
    updated_at timestamptz
  );
  ALTER TABLE mc_records ADD COLUMN IF NOT EXISTS start_weight double precision;
  CREATE TABLE IF NOT EXISTS mc_invites (
    code_hash text PRIMARY KEY,
    expires_at timestamptz NOT NULL,
    used_by text REFERENCES mc_accounts(id)
  );
  CREATE TABLE IF NOT EXISTS mc_sessions (
    token_hash text PRIMARY KEY,
    account_id text NOT NULL REFERENCES mc_accounts(id),
    expires_at timestamptz NOT NULL
  );
  ALTER TABLE mc_sessions ADD COLUMN IF NOT EXISTS coach_key_hash text;
  CREATE INDEX IF NOT EXISTS mc_session_account_idx ON mc_sessions(account_id);
`;

export async function initializeGroupDatabase(database) {
  await database.transaction(async connection => {
    // Serialize initialization across cold starts.
    await connection.query('SELECT pg_advisory_xact_lock(64821937)');
    await connection.exec(schema);
  });
  return database;
}

export function postgresGroupDatabase(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000 });
  pool.on('error', () => console.error('MealCare database idle connection failed'));
  return {
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work({ query: (...args) => client.query(...args), exec: sql => client.query(sql) });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

let database;
export function productionGroupDatabase() {
  if (!database) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) return null;
    database = initializeGroupDatabase(postgresGroupDatabase(url)).catch(error => {
      database = undefined;
      throw error;
    });
  }
  return database;
}
