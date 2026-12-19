import { NextResponse } from "next/server";
import { getPublicBootstrap } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getPublicBootstrap();
    return NextResponse.json(data);
  } catch (err) {
    console.error("Bootstrap error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data restoran." },
      { status: 500 }
    );
  }
}
