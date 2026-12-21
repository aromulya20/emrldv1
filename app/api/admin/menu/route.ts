import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { deleteMenuItem, upsertMenuItem } from "@/lib/db";

export const dynamic = "force-dynamic";

const menuSchema = z.object({
  id: z.string().optional(),
  category: z.enum(["makanan", "minuman"]),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).default(""),
  price: z.number().int().min(0),
  photoUrl: z.string().trim().default(""),
  isAvailable: z.boolean().default(true),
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
    const parsed = menuSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data menu tidak valid." },
        { status: 400 }
      );
    }
    const menuItem = await upsertMenuItem(parsed.data);
    return NextResponse.json({ menuItem });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan menu." },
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
  await deleteMenuItem(id);
  return NextResponse.json({ ok: true });
}
