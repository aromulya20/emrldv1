import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentMasterAdmin } from "@/lib/auth";
import {
  deleteAdminUser,
  listAdminUsers,
  upsertAdminUser,
} from "@/lib/db/admin-users";

export const dynamic = "force-dynamic";

const userSchema = z.object({
  id: z.string().optional(),
  username: z.string().trim().min(3, "Username minimal 3 karakter.").max(32),
  fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(80),
  role: z.enum(["master", "admin"]),
  permissions: z
    .array(z.enum(["reservations", "kitchen", "locations", "menu", "backup"]))
    .default([]),
  password: z.string().max(100).optional(),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const master = await getCurrentMasterAdmin();
  if (!master) {
    return NextResponse.json(
      { error: "Akses ditolak. Khusus Master Admin." },
      { status: 403 }
    );
  }
  const users = await listAdminUsers();
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const master = await getCurrentMasterAdmin();
  if (!master) {
    return NextResponse.json(
      { error: "Akses ditolak. Khusus Master Admin." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const parsed = userSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data user tidak valid." },
        { status: 400 }
      );
    }
    const user = await upsertAdminUser(parsed.data, master.id);
    return NextResponse.json({ user });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan user." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const master = await getCurrentMasterAdmin();
  if (!master) {
    return NextResponse.json(
      { error: "Akses ditolak. Khusus Master Admin." },
      { status: 403 }
    );
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID user wajib diisi." }, { status: 400 });
  }

  try {
    await deleteAdminUser(id, master.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus user." },
      { status: 400 }
    );
  }
}
