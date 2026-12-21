import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { updateReservationStatus } from "@/lib/db";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.enum(["pending", "confirmed", "cancelled"]),
  adminNote: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, allowed } = await hasCurrentAdminPermission("reservations");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin Validasi Pesanan." },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Status tidak valid." },
        { status: 400 }
      );
    }

    const reservation = await updateReservationStatus(
      id,
      parsed.data.status,
      parsed.data.adminNote
    );
    return NextResponse.json({ reservation });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memperbarui reservasi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
