import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_FOLDERS = new Set(["proofs", "locations", "menu", "promos"]);
const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ folder: string; filename: string }> }
) {
  const { folder, filename } = await context.params;
  if (!ALLOWED_FOLDERS.has(folder)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const safeName = path.basename(filename);
  if (safeName !== filename || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    return new NextResponse("Invalid filename", { status: 400 });
  }

  const ext = path.extname(safeName).toLowerCase();
  if (ext === ".pdf" && folder !== "promos") {
    return new NextResponse("Not found", { status: 404 });
  }
  const contentType = CONTENT_TYPES[ext];
  if (!contentType) {
    return new NextResponse("Unsupported file type", { status: 400 });
  }

  try {
    const filePath = path.join(process.cwd(), "public", "uploads", folder, safeName);
    const buffer = await fs.readFile(filePath);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
