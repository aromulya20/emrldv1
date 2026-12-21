import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { put } from "@vercel/blob";

const ALLOWED_IMAGE_TYPES = new Set([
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
  "application/pdf": "pdf",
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

export async function saveUploadedFile(
  file: File,
  folder: UploadFolder
): Promise<{ url: string; fileType: "image" | "pdf" }> {
  const isPdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");

  if (isPdf && folder !== "promos") {
    throw new Error("Format PDF hanya didukung untuk Buku Menu & Poster.");
  }

  if (!isPdf && !ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error(
      folder === "promos"
        ? "Format file tidak didukung. Gunakan JPG, PNG, WebP, atau PDF."
        : "Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP."
    );
  }

  if (file.size <= 0 || file.size > MAX_BYTES) {
    throw new Error("Ukuran file maksimal 4 MB.");
  }

  const contentType = isPdf ? "application/pdf" : file.type;
  const ext = EXT_BY_TYPE[contentType] ?? (isPdf ? "pdf" : "jpg");
  const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const relPath = `${folder}/${fileName}`;
  const fileType: "image" | "pdf" = isPdf ? "pdf" : "image";

  const rwToken = getBlobReadWriteToken();
  const storeId = getBlobStoreId();

  if (rwToken || storeId) {
    try {
      const blob = await put(relPath, file, {
        access: "public",
        addRandomSuffix: true,
        contentType,
        ...(rwToken ? { token: rwToken } : { storeId }),
      });
      return { url: blob.url, fileType };
    } catch (err) {
      console.error("Vercel Blob put() error:", err);
      throw new Error(
        "Gagal menyimpan file ke Vercel Blob. Periksa konfigurasi store Blob di Vercel."
      );
    }
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // On Vercel without Blob configured, return a data URL fallback so uploads
  // don't crash on the read-only filesystem (/var/task).
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return {
      url: `data:${contentType};base64,${buffer.toString("base64")}`,
      fileType,
    };
  }

  // Local disk storage for local development (served dynamically via /api/uploads/...)
  const uploadDir = path.join(process.cwd(), "public", "uploads", folder);
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(path.join(uploadDir, fileName), buffer);
  return { url: `/api/uploads/${folder}/${fileName}`, fileType };
}

export async function saveUploadedImage(
  file: File,
  folder: UploadFolder
): Promise<string> {
  const saved = await saveUploadedFile(file, folder);
  return saved.url;
}
