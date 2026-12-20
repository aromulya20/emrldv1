import fs from "fs/promises";
import os from "os";
import path from "path";
import type { LocalDbSchema } from "../types";
import { buildSeedData } from "./seed";

function isReadOnlyRuntime(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

const DB_DIR = isReadOnlyRuntime()
  ? path.join(os.tmpdir(), "emerald-local-data")
  : path.join(process.cwd(), ".local-data");
const DB_PATH = path.join(DB_DIR, "db.json");

const globalForDb = globalThis as typeof globalThis & {
  __emeraldMemoryDb?: LocalDbSchema;
};

let writeQueue: Promise<unknown> = Promise.resolve();

async function ensureDbFile(): Promise<LocalDbSchema> {
  if (isReadOnlyRuntime() && globalForDb.__emeraldMemoryDb) {
    return globalForDb.__emeraldMemoryDb;
  }

  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as LocalDbSchema;
    if (isReadOnlyRuntime()) {
      globalForDb.__emeraldMemoryDb = parsed;
    }
    return parsed;
  } catch {
    const seed = buildSeedData();
    try {
      await fs.mkdir(DB_DIR, { recursive: true });
      await fs.writeFile(DB_PATH, JSON.stringify(seed, null, 2), "utf8");
    } catch {
      // Fall back to in-memory seed if filesystem is unavailable
    }
    if (isReadOnlyRuntime()) {
      globalForDb.__emeraldMemoryDb = seed;
    }
    return seed;
  }
}

export async function readLocalDb(): Promise<LocalDbSchema> {
  return ensureDbFile();
}

export async function mutateLocalDb<T>(
  mutator: (db: LocalDbSchema) => Promise<T> | T
): Promise<T> {
  const run = async () => {
    const db = await ensureDbFile();
    const result = await mutator(db);
    if (isReadOnlyRuntime()) {
      globalForDb.__emeraldMemoryDb = db;
    }
    try {
      await fs.mkdir(DB_DIR, { recursive: true });
      const tempPath = `${DB_PATH}.tmp`;
      await fs.writeFile(tempPath, JSON.stringify(db, null, 2), "utf8");
      await fs.rename(tempPath, DB_PATH);
    } catch {
      // In-memory state already updated on read-only runtimes
    }
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}
