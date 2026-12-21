import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasCurrentAdminPermission } from "@/lib/auth";
import {
  deleteReservation,
  markReservationWaSent,
  updateAdminReservationDetails,
  updateReservationStatus,
} from "@/lib/db";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.enum(["pending", "confirmed", "cancelled"]).optional(),
  adminNote: z.string().max(300).optional(),
  customerName: z.string().trim().min(2).max(80).optional(),
  customerPhone: z.string().trim().min(8).max(20).optional(),
  reservationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  locationId: z.string().min(1).optional(),
  seatCount: z.number().int().min(1).max(200).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(200),
        notes: z.string().max(120).optional(),
      })
    )
    .optional(),
  dpAmount: z.number().min(0).optional(),
  bankTarget: z.string().trim().max(100).optional(),
  senderName: z.string().trim().max(80).optional(),
  customerNote: z.string().max(300).optional(),
  markReminderSent: z.boolean().optional(),
  markThankYouSent: z.boolean().optional(),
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
        { error: parsed.error.issues[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    if (parsed.data.markReminderSent) {
      const reservation = await markReservationWaSent(id, "reminder");
      return NextResponse.json({ reservation });
    }
    if (parsed.data.markThankYouSent) {
      const reservation = await markReservationWaSent(id, "thankyou");
      return NextResponse.json({ reservation });
    }

    const hasDetailEdit =
      parsed.data.customerName !== undefined ||
      parsed.data.customerPhone !== undefined ||
      parsed.data.reservationDate !== undefined ||
      parsed.data.locationId !== undefined ||
      parsed.data.seatCount !== undefined ||
      parsed.data.items !== undefined ||
      parsed.data.dpAmount !== undefined ||
      parsed.data.bankTarget !== undefined ||
      parsed.data.senderName !== undefined ||
      parsed.data.customerNote !== undefined;

    if (hasDetailEdit) {
      const reservation = await updateAdminReservationDetails(id, parsed.data);
      return NextResponse.json({ reservation });
    }

    if (!parsed.data.status) {
      return NextResponse.json(
        { error: "Status wajib diisi." },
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

export async function DELETE(
  _req: NextRequest,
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
    await deleteReservation(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus reservasi." },
      { status: 400 }
    );
  }
}
