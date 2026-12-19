import fs from "fs/promises";
import path from "path";
import type { LocalDbSchema } from "../types";
import { buildSeedData } from "./seed";

const DB_DIR = path.join(process.cwd(), ".local-data");
const DB_PATH = path.join(DB_DIR, "db.json");

let writeQueue: Promise<unknown> = Promise.resolve();

async function ensureDbFile(): Promise<LocalDbSchema> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as LocalDbSchema;
    return parsed;
  } catch {
    const seed = buildSeedData();
    await fs.mkdir(DB_DIR, { recursive: true });
    await fs.writeFile(DB_PATH, JSON.stringify(seed, null, 2), "utf8");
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
    await fs.mkdir(DB_DIR, { recursive: true });
    const tempPath = `${DB_PATH}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(db, null, 2), "utf8");
    await fs.rename(tempPath, DB_PATH);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}
