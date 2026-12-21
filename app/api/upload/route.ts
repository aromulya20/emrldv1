import { NextRequest, NextResponse } from "next/server";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { saveUploadedFile, type UploadFolder } from "@/lib/storage";
import { getOperationalStatus } from "@/lib/time";

export const dynamic = "force-dynamic";

const ALLOWED_FOLDERS = new Set<UploadFolder>([
  "proofs",
  "locations",
  "menu",
  "promos",
]);

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`upload:${ip}`, 30, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak unggahan dalam waktu singkat. Coba lagi nanti." },
      { status: 429 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const folderRaw = String(formData.get("folder") || "proofs") as UploadFolder;

    if (!ALLOWED_FOLDERS.has(folderRaw)) {
      return NextResponse.json(
        { error: "Folder upload tidak valid." },
        { status: 400 }
      );
    }

    if (folderRaw === "proofs") {
      const db = await readDb();
      const op = getOperationalStatus(db.settings);
      if (!op.isOpen) {
        return NextResponse.json({ error: op.message }, { status: 403 });
      }
    } else {
      const neededPerm = folderRaw === "locations" ? "locations" : "menu";
      const { user, allowed } = await hasCurrentAdminPermission(neededPerm);
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (!allowed) {
        return NextResponse.json(
          { error: "Anda tidak memiliki izin mengunggah file ke folder ini." },
          { status: 403 }
        );
      }
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File tidak ditemukan." },
        { status: 400 }
      );
    }

    const saved = await saveUploadedFile(file, folderRaw);
    return NextResponse.json(saved);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mengunggah file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
