import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";
import ReceiptView from "@/components/customer/ReceiptView";
import { getPublicBootstrap, getReservationByCode } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const [reservation, bootstrap] = await Promise.all([
    getReservationByCode(decodeURIComponent(code)),
    getPublicBootstrap(),
  ]);

  if (!reservation) {
    return (
      <main className="min-h-dvh bg-[#faf8f4] flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-white border border-[#e6dfd3] rounded-3xl p-6 text-center space-y-4 shadow-xs">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <SearchX className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1a2420]">
              Kode Booking Tidak Ditemukan
            </h1>
            <p className="text-xs text-[#5c6b64] mt-1">
              Tidak ada reservasi dengan kode <strong>{code.toUpperCase()}</strong>.
              Periksa kembali kode Anda.
            </p>
          </div>
          <Link
            href="/"
            className="w-full h-11 rounded-xl bg-[#0f4c3a] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Beranda
          </Link>
        </div>
      </main>
    );
  }

  return (
    <ReceiptView
      reservation={reservation}
      restaurantName={bootstrap.settings.restaurantName}
      address={bootstrap.settings.address}
      adminWhatsapp={bootstrap.settings.adminWhatsapp}
    />
  );
}
