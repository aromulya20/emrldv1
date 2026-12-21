import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { deleteLocation, upsertLocation } from "@/lib/db";

export const dynamic = "force-dynamic";

const locSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).default(""),
  photoUrl: z.string().trim().default(""),
  totalSeats: z.number().int().min(1).max(500),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(1),
});

export async function POST(req: NextRequest) {
  const { user, allowed } = await hasCurrentAdminPermission("locations");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin Kelompok Tempat." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const parsed = locSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data lokasi tidak valid." },
        { status: 400 }
      );
    }
    const location = await upsertLocation(parsed.data);
    return NextResponse.json({ location });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan lokasi." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { user, allowed } = await hasCurrentAdminPermission("locations");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin Kelompok Tempat." },
      { status: 403 }
    );
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID wajib." }, { status: 400 });
  }
  await deleteLocation(id);
  return NextResponse.json({ ok: true });
}
