import { neon } from "@neondatabase/serverless";
import type { LocalDbSchema } from "../types";
import { buildSeedData } from "./seed";

export function getDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.DATABASE_URL_POOLED ||
    process.env.POSTGRES_URL ||
    ""
  ).trim();
}

function getSql() {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error("DATABASE_URL belum dikonfigurasi.");
  }
  return neon(url);
}

let schemaReadyPromise: Promise<void> | null = null;

async function ensureSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS app_state (
          id TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          version INT NOT NULL DEFAULT 1,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        ALTER TABLE app_state
        ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1
      `;
      const existing = await sql`SELECT id FROM app_state WHERE id = 'main'`;
      if (existing.length === 0) {
        const seed = buildSeedData();
        await sql`
          INSERT INTO app_state (id, payload, version, updated_at)
          VALUES ('main', ${JSON.stringify(seed)}::jsonb, 1, NOW())
          ON CONFLICT (id) DO NOTHING
        `;
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

export async function readPostgresDb(): Promise<LocalDbSchema> {
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`SELECT payload FROM app_state WHERE id = 'main' LIMIT 1`;
  if (rows.length === 0) {
    const seed = buildSeedData();
    await sql`
      INSERT INTO app_state (id, payload, version, updated_at)
      VALUES ('main', ${JSON.stringify(seed)}::jsonb, 1, NOW())
      ON CONFLICT (id) DO NOTHING
    `;
    return seed;
  }
  return rows[0].payload as LocalDbSchema;
}

/**
 * Optimistic atomic update on Neon Postgres using an integer version counter
 * (reliable across all timezones and drivers, no updated_at text format risk).
 */
export async function mutatePostgresDb<T>(
  mutator: (db: LocalDbSchema) => Promise<T> | T
): Promise<T> {
  await ensureSchema();
  const sql = getSql();

  for (let attempt = 0; attempt < 8; attempt++) {
    const rows =
      await sql`SELECT payload, version FROM app_state WHERE id = 'main' LIMIT 1`;

    if (rows.length === 0) {
      const seed = buildSeedData();
      await sql`
        INSERT INTO app_state (id, payload, version, updated_at)
        VALUES ('main', ${JSON.stringify(seed)}::jsonb, 1, NOW())
        ON CONFLICT (id) DO NOTHING
      `;
      continue;
    }

    const current = rows[0].payload as LocalDbSchema;
    const version = Number(rows[0].version ?? 1);

    const clone: LocalDbSchema = structuredClone(current);
    const result = await mutator(clone);

    const updated = await sql`
      UPDATE app_state
      SET payload = ${JSON.stringify(clone)}::jsonb,
          version = version + 1,
          updated_at = NOW()
      WHERE id = 'main' AND version = ${version}
      RETURNING id
    `;

    if (updated.length > 0) {
      return result;
    }
  }

  throw new Error(
    "Sistem sedang sibuk memproses reservasi lain. Silakan coba beberapa detik lagi."
  );
}
