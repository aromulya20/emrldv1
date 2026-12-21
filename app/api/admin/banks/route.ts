import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { deleteBankAccount, upsertBankAccount } from "@/lib/db";

export const dynamic = "force-dynamic";

const bankSchema = z.object({
  id: z.string().optional(),
  bankName: z.string().trim().min(2).max(40),
  accountNumber: z.string().trim().min(4).max(50),
  accountHolder: z.string().trim().min(2).max(100),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(1),
});

export async function POST(req: NextRequest) {
  const { user, allowed } = await hasCurrentAdminPermission("backup");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin Backup & Pengaturan." },
      { status: 403 }
    );
  }
  try {
    const body = await req.json();
    const parsed = bankSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data rekening tidak valid." },
        { status: 400 }
      );
    }
    const bankAccount = await upsertBankAccount(parsed.data);
    return NextResponse.json({ bankAccount });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan rekening." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { user, allowed } = await hasCurrentAdminPermission("backup");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin Backup & Pengaturan." },
      { status: 403 }
    );
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID wajib." }, { status: 400 });
  }
  await deleteBankAccount(id);
  return NextResponse.json({ ok: true });
}
