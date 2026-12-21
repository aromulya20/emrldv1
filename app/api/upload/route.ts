import { NextRequest, NextResponse } from "next/server";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { saveUploadedImage, type UploadFolder } from "@/lib/storage";

export const dynamic = "force-dynamic";

const ALLOWED_FOLDERS = new Set<UploadFolder>([
  "proofs",
  "locations",
  "menu",
  "promos",
]);

export async function POST(req: NextRequest) {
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

    // Only authorized admins can upload location, menu, or promo images
    if (folderRaw !== "proofs") {
      const neededPerm = folderRaw === "locations" ? "locations" : "menu";
      const { user, allowed } = await hasCurrentAdminPermission(neededPerm);
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (!allowed) {
        return NextResponse.json(
          { error: "Anda tidak memiliki izin mengunggah gambar ke folder ini." },
          { status: 403 }
        );
      }
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File gambar tidak ditemukan." },
        { status: 400 }
      );
    }

    const url = await saveUploadedImage(file, folderRaw);
    return NextResponse.json({ url });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mengunggah file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
