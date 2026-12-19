import { getPublicBootstrap } from "@/lib/db";
import { getTodayWib } from "@/lib/time";
import ReservationFlow from "@/components/customer/ReservationFlow";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialData = await getPublicBootstrap();
  const todayWib = getTodayWib();

  return <ReservationFlow initialData={initialData} todayWib={todayWib} />;
}
