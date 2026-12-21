/**
 * Validates that a media URL uses a safe scheme (relative app path, HTTPS, or
 * allowed base64 data URI) to prevent javascript: or untrusted XSS injection.
 */
export function isSafeMediaUrl(
  url: string,
  options: { allowPdfData?: boolean } = {}
): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (
    trimmed.startsWith("/api/uploads/") ||
    trimmed.startsWith("/images/") ||
    trimmed.startsWith("/uploads/")
  ) {
    return !trimmed.includes("..");
  }
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return true;
  }
  if (
    trimmed.startsWith("data:image/jpeg;base64,") ||
    trimmed.startsWith("data:image/jpg;base64,") ||
    trimmed.startsWith("data:image/png;base64,") ||
    trimmed.startsWith("data:image/webp;base64,")
  ) {
    return true;
  }
  if (
    options.allowPdfData &&
    trimmed.startsWith("data:application/pdf;base64,")
  ) {
    return true;
  }
  return false;
}

export function isPdfAsset(asset: {
  imageUrl?: string;
  fileType?: "image" | "pdf";
}): boolean {
  if (asset.fileType === "pdf") return true;
  const url = (asset.imageUrl || "").toLowerCase();
  return (
    url.startsWith("data:application/pdf") ||
    url.split("?")[0].endsWith(".pdf")
  );
}
