"use client";

/**
 * Compress and resize image in the browser before uploading so uploads are
 * lightweight, fast on Android/iOS mobile networks, and stay well under
 * Vercel's serverless request payload limit.
 */
export async function compressImageFile(
  file: File,
  maxWidth = 1280,
  quality = 0.8
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File harus berupa gambar (JPG, PNG, atau WebP).");
  }

  // Skip resizing very small images or SVGs
  if (file.type === "image/svg+xml" || file.size < 180 * 1024) {
    return file;
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal membaca file gambar."));
      el.src = bitmapUrl;
    });

    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const targetW = Math.round(img.width * scale);
    const targetH = Math.round(img.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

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
    folder === "proofs" ? 1280 : 1440,
    folder === "proofs" ? 0.78 : 0.82
  );

  const formData = new FormData();
  formData.append("file", compressed);
  formData.append("folder", folder);

  const res = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || "Gagal mengunggah gambar.");
  }
  return data.url;
}
