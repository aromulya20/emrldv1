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

  if (file.type === "image/svg+xml") {
    return file;
  }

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

export async function uploadAssetToServer(
  file: File,
  folder: "proofs" | "locations" | "menu" | "promos"
): Promise<{ url: string; fileType: "image" | "pdf" }> {
  const isPdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");

  if (isPdf && folder !== "promos") {
    throw new Error("File PDF hanya dapat diunggah untuk Buku Menu / Poster.");
  }

  let fileToSend = file;
  if (isPdf) {
    if (file.size > 4 * 1024 * 1024) {
      throw new Error("Ukuran file PDF maksimal 4 MB.");
    }
  } else {
    fileToSend = await compressImageFile(
      file,
      folder === "proofs" ? 960 : 1280,
      folder === "proofs" ? 0.72 : 0.78
    );
  }

  const formData = new FormData();
  formData.append("file", fileToSend);
  formData.append("folder", folder);

  const res = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  const { data } = await parseJsonSafe<{
    url?: string;
    fileType?: "image" | "pdf";
    error?: string;
  }>(res);
  if (!res.ok || !data?.url) {
    if (res.status === 413) {
      throw new Error(
        "Ukuran file terlalu besar. Pastikan ukuran gambar/PDF di bawah 4 MB."
      );
    }
    throw new Error(
      data?.error || `Gagal mengunggah file (HTTP ${res.status}).`
    );
  }
  return {
    url: data.url,
    fileType: data.fileType ?? (isPdf ? "pdf" : "image"),
  };
}

export async function uploadImageToServer(
  file: File,
  folder: "proofs" | "locations" | "menu" | "promos"
): Promise<string> {
  const result = await uploadAssetToServer(file, folder);
  return result.url;
}
