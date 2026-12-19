import { neon } from "@neondatabase/serverless";
import type { LocalDbSchema } from "../types";
import { buildSeedData } from "./seed";

function getSql() {
  const url = process.env.DATABASE_URL;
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
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      const existing = await sql`SELECT id FROM app_state WHERE id = 'main'`;
      if (existing.length === 0) {
        const seed = buildSeedData();
        await sql`
          INSERT INTO app_state (id, payload, updated_at)
          VALUES ('main', ${JSON.stringify(seed)}::jsonb, NOW())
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
    return buildSeedData();
  }
  return rows[0].payload as LocalDbSchema;
}

/**
 * Optimistic atomic update on Neon Postgres using updated_at compare-and-swap
 * retries, guaranteeing concurrent 10-minute seat locks never double-book seats.
 */
export async function mutatePostgresDb<T>(
  mutator: (db: LocalDbSchema) => Promise<T> | T
): Promise<T> {
  await ensureSchema();
  const sql = getSql();

  for (let attempt = 0; attempt < 8; attempt++) {
    const rows =
      await sql`SELECT payload, updated_at::text AS ver FROM app_state WHERE id = 'main' LIMIT 1`;
    const current = (rows[0]?.payload as LocalDbSchema) ?? buildSeedData();
    const version = (rows[0]?.ver as string) ?? "";

    const clone: LocalDbSchema = structuredClone(current);
    const result = await mutator(clone);

    const updated = await sql`
      UPDATE app_state
      SET payload = ${JSON.stringify(clone)}::jsonb,
          updated_at = clock_timestamp()
      WHERE id = 'main' AND updated_at::text = ${version}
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
