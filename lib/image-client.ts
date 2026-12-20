"use client";

export async function parseJsonSafe<T>(
  res: Response
): Promise<{ data: T | null; rawText: string }> {
  const rawText = await res.text();
  if (!rawText) return { data: null, rawText: "" };
  try {
    return { data: JSON.parse(rawText) as T, rawText };
  } catch {
    return { data: null, rawText };
  }
}

/**
 * Compress and resize image in the browser before uploading so uploads are
 * lightweight, fast on Android/iOS mobile networks, and stay well under
 * Vercel's serverless request payload limit (4.5 MB).
 */
export async function compressImageFile(
  file: File,
  maxWidth = 960,
  quality = 0.72
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File harus berupa gambar (JPG, PNG, atau WebP).");
  }

  // Keep SVG untouched
  if (file.type === "image/svg+xml") {
    return file;
  }

  // Always compress non-JPEG or files > 100KB so screenshots stay small
  if (file.type === "image/jpeg" && file.size < 100 * 1024) {
    return file;
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new Error(
            "Gagal membaca file gambar. Pastikan formatnya JPG, PNG, atau WebP (bukan HEIC)."
          )
        );
      el.src = bitmapUrl;
    });

    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    // White background so transparent PNGs convert cleanly to JPEG
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!blob) return file;

    const cleanName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], cleanName, { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function uploadImageToServer(
  file: File,
  folder: "proofs" | "locations" | "menu" | "promos"
): Promise<string> {
  const compressed = await compressImageFile(
    file,
    folder === "proofs" ? 960 : 1280,
    folder === "proofs" ? 0.72 : 0.78
  );

  const formData = new FormData();
  formData.append("file", compressed);
  formData.append("folder", folder);

  const res = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  const { data } = await parseJsonSafe<{ url?: string; error?: string }>(res);
  if (!res.ok || !data?.url) {
    if (res.status === 413) {
      throw new Error(
        "Ukuran gambar terlalu besar. Coba gunakan tangkapan layar (screenshot) atau kompres gambar terlebih dahulu."
      );
    }
    throw new Error(data?.error || `Gagal mengunggah gambar (HTTP ${res.status}).`);
  }
  return data.url;
}
