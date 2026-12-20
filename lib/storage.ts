import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { put } from "@vercel/blob";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_BYTES = 4 * 1024 * 1024; // 4MB

export type UploadFolder = "proofs" | "locations" | "menu" | "promos";

export function getBlobReadWriteToken(): string {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return process.env.BLOB_READ_WRITE_TOKEN.trim();
  }
  const prefixedKey = Object.keys(process.env).find(
    (k) => k.endsWith("_BLOB_READ_WRITE_TOKEN") && process.env[k]
  );
  return prefixedKey ? (process.env[prefixedKey] || "").trim() : "";
}

export function getBlobStoreId(): string {
  if (process.env.BLOB_STORE_ID) {
    return process.env.BLOB_STORE_ID.trim();
  }
  const prefixedKey = Object.keys(process.env).find(
    (k) => k.endsWith("_BLOB_STORE_ID") && process.env[k]
  );
  return prefixedKey ? (process.env[prefixedKey] || "").trim() : "";
}

export function isBlobConfigured(): boolean {
  return Boolean(getBlobReadWriteToken() || getBlobStoreId());
}

export function getBlobEnvKeyNames(): string[] {
  return Object.keys(process.env)
    .filter((k) => k.includes("BLOB"))
    .sort();
}

export async function saveUploadedImage(
  file: File,
  folder: UploadFolder
): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error(
      "Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP."
    );
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    throw new Error("Ukuran gambar maksimal 4 MB.");
  }

  const ext = EXT_BY_TYPE[file.type] ?? "jpg";
  const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const relPath = `${folder}/${fileName}`;

  const rwToken = getBlobReadWriteToken();
  const storeId = getBlobStoreId();

  if (rwToken || storeId) {
    try {
      const blob = await put(relPath, file, {
        access: "public",
        addRandomSuffix: true,
        contentType: file.type,
        ...(rwToken ? { token: rwToken } : { storeId }),
      });
      return blob.url;
    } catch (err) {
      console.error("Vercel Blob put() error:", err);
      // Graceful fallback only if running without working Blob credentials
      if (!(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)) {
        throw err;
      }
      throw new Error(
        "Gagal menyimpan gambar ke Vercel Blob. Periksa konfigurasi store Blob di Vercel."
      );
    }
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // On Vercel without Blob configured, return a data URL fallback so uploads
  // don't crash on the read-only filesystem (/var/task).
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return `data:${file.type};base64,${buffer.toString("base64")}`;
  }

  // Local disk storage for local development (served dynamically via /api/uploads/...)
  const uploadDir = path.join(process.cwd(), "public", "uploads", folder);
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(path.join(uploadDir, fileName), buffer);
  return `/api/uploads/${folder}/${fileName}`;
}
