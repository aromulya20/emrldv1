import type { Reservation, ReservationStatus } from "./types";

const STORAGE_KEY = "emerald_my_reservations_v1";
const MAX_HISTORY_ITEMS = 20;

export interface CustomerHistoryItem {
  code: string;
  customerName: string;
  reservationDate: string;
  locationName: string;
  seatCount: number;
  dpAmount: number;
  subtotal: number;
  status: ReservationStatus;
  itemCount: number;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

function safeRead(): CustomerHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CustomerHistoryItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as CustomerHistoryItem).code === "string"
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

function safeWrite(items: CustomerHistoryItem[]) {
  if (typeof window === "undefined") return;
  try {
    const trimmed = items
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, MAX_HISTORY_ITEMS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function readCustomerHistory(): CustomerHistoryItem[] {
  return safeRead();
}

export function saveReservationToHistory(
  res: Reservation | CustomerHistoryItem
): CustomerHistoryItem[] {
  const itemCount =
    "items" in res
      ? res.items.reduce((sum, item) => sum + item.quantity, 0)
      : res.itemCount;

  const entry: CustomerHistoryItem = {
    code: res.code.trim().toUpperCase(),
    customerName: res.customerName,
    reservationDate: res.reservationDate,
    locationName: res.locationName,
    seatCount: res.seatCount,
    dpAmount: res.dpAmount,
    subtotal: res.subtotal,
    status: res.status,
    itemCount,
    adminNote: res.adminNote || "",
    createdAt: res.createdAt,
    updatedAt: res.updatedAt,
  };

  const current = safeRead().filter(
    (item) => item.code.toUpperCase() !== entry.code
  );
  const next = [entry, ...current].slice(0, MAX_HISTORY_ITEMS);
  safeWrite(next);
  return next;
}

export function removeReservationFromHistory(
  code: string
): CustomerHistoryItem[] {
  const normalized = code.trim().toUpperCase();
  const next = safeRead().filter(
    (item) => item.code.toUpperCase() !== normalized
  );
  safeWrite(next);
  return next;
}

export async function syncCustomerHistory(): Promise<{
  items: CustomerHistoryItem[];
  synced: boolean;
}> {
  const local = safeRead();
  if (local.length === 0) {
    return { items: [], synced: true };
  }

  try {
    const res = await fetch("/api/reservations/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ codes: local.map((i) => i.code) }),
    });
    if (!res.ok) {
      return { items: local, synced: false };
    }
    const data = (await res.json()) as {
      reservations?: CustomerHistoryItem[];
    };
    const freshList = data.reservations ?? [];
    if (freshList.length === 0) {
      // Keep local list as-is only if server returned empty (e.g. cold serverless fallback)
      return { items: local, synced: true };
    }

    const freshMap = new Map(
      freshList.map((r) => [r.code.toUpperCase(), r])
    );

    // Update existing entries with authoritative server status/details
    const merged = local.map((oldItem) => {
      const fresh = freshMap.get(oldItem.code.toUpperCase());
      return fresh ? { ...oldItem, ...fresh } : oldItem;
    });

    safeWrite(merged);
    return { items: merged, synced: true };
  } catch {
    return { items: local, synced: false };
  }
}
