import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { deletePromoAsset, upsertPromoAsset } from "@/lib/db";
import { isSafeMediaUrl } from "@/lib/security";

export const dynamic = "force-dynamic";

const promoSchema = z.object({
  id: z.string().optional(),
  kind: z.enum(["menu_book", "discount_poster"]),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(300).default(""),
  imageUrl: z
    .string()
    .trim()
    .min(1, "Gambar atau PDF wajib diunggah.")
    .refine(
      (v) => isSafeMediaUrl(v, { allowPdfData: true }),
      "URL file tidak valid."
    ),
  fileType: z.enum(["image", "pdf"]).optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(1),
});

export async function POST(req: NextRequest) {
  const { user, allowed } = await hasCurrentAdminPermission("menu");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin Menu & Poster." },
      { status: 403 }
    );
  }
  try {
    const body = await req.json();
    const parsed = promoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data aset tidak valid." },
        { status: 400 }
      );
    }
    const inferredType: "image" | "pdf" =
      parsed.data.fileType ||
      (parsed.data.imageUrl.toLowerCase().includes("application/pdf") ||
      parsed.data.imageUrl.toLowerCase().split("?")[0].endsWith(".pdf")
        ? "pdf"
        : "image");

    const asset = await upsertPromoAsset({
      ...parsed.data,
      fileType: inferredType,
    });
    return NextResponse.json({ asset });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan aset." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { user, allowed } = await hasCurrentAdminPermission("menu");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin Menu & Poster." },
      { status: 403 }
    );
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID wajib." }, { status: 400 });
  }
  await deletePromoAsset(id);
  return NextResponse.json({ ok: true });
}
