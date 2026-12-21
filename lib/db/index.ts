import crypto from "crypto";
import { generateBookingCode } from "../format";
import { getOperationalStatus, isValidDateStr } from "../time";
import type {
  BankAccount,
  BackupLog,
  DateQuotaSummary,
  LocalDbSchema,
  LocationAvailability,
  LocationGroup,
  MenuItem,
  PromoAsset,
  Reservation,
  ReservationMenuItem,
  ReservationStatus,
  RestaurantSettings,
  SeatLock,
} from "../types";
import { mutateLocalDb, readLocalDb } from "./local-store";
import {
  getDatabaseUrl,
  mutatePostgresDb,
  readPostgresDb,
} from "./postgres-store";

function isPostgresEnabled(): boolean {
  return Boolean(getDatabaseUrl());
}

export async function readDb(): Promise<LocalDbSchema> {
  return isPostgresEnabled() ? readPostgresDb() : readLocalDb();
}

export async function mutateDb<T>(
  mutator: (db: LocalDbSchema) => Promise<T> | T
): Promise<T> {
  return isPostgresEnabled() ? mutatePostgresDb(mutator) : mutateLocalDb(mutator);
}

function purgeExpiredLocks(db: LocalDbSchema, nowMs = Date.now()) {
  db.seatLocks = db.seatLocks.filter(
    (lock) => new Date(lock.expiresAt).getTime() > nowMs
  );
}

function computeUsedSeats(
  db: LocalDbSchema,
  date: string,
  locationId: string,
  excludeSessionToken?: string,
  nowMs = Date.now()
) {
  const reserved = db.reservations
    .filter(
      (r) =>
        r.reservationDate === date &&
        r.locationId === locationId &&
        r.status !== "cancelled"
    )
    .reduce((sum, r) => sum + r.seatCount, 0);

  const locked = db.seatLocks
    .filter(
      (l) =>
        l.reservationDate === date &&
        l.locationId === locationId &&
        new Date(l.expiresAt).getTime() > nowMs &&
        (!excludeSessionToken || l.sessionToken !== excludeSessionToken)
    )
    .reduce((sum, l) => sum + l.seatCount, 0);

  return { reserved, locked };
}

export async function getPublicBootstrap() {
  const db = await readDb();
  const op = getOperationalStatus(db.settings);

  return {
    settings: {
      restaurantName: db.settings.restaurantName,
      tagline: db.settings.tagline,
      address: db.settings.address,
      adminWhatsapp: db.settings.adminWhatsapp,
      minDpPercent: db.settings.minDpPercent,
      openHourWib: db.settings.openHourWib,
      closeHourWib: db.settings.closeHourWib,
      lockMinutes: db.settings.lockMinutes,
    },
    operational: op,
    bankAccounts: db.bankAccounts
      .filter((b) => b.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder),
    promoAssets: db.promoAssets
      .filter((p) => p.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder),
    menuItems: db.menuItems
      .filter((m) => m.isAvailable)
      .sort((a, b) => a.sortOrder - b.sortOrder),
    locationsCount: db.locations.filter((l) => l.isActive).length,
    totalSeats: db.locations
      .filter((l) => l.isActive)
      .reduce((s, l) => s + l.totalSeats, 0),
  };
}

export async function getDateQuotas(
  startDate: string,
  days: number,
  excludeSessionToken?: string
): Promise<DateQuotaSummary[]> {
  const db = await readDb();
  const nowMs = Date.now();
  const activeLocs = db.locations.filter((l) => l.isActive);
  const totalCapacity = activeLocs.reduce((s, l) => s + l.totalSeats, 0);

  const [y, m, d] = startDate.split("-").map(Number);
  const out: DateQuotaSummary[] = [];

  for (let i = 0; i < days; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const dateStr = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;

    let reservedSeats = 0;
    let lockedSeats = 0;
    for (const loc of activeLocs) {
      const used = computeUsedSeats(
        db,
        dateStr,
        loc.id,
        excludeSessionToken,
        nowMs
      );
      reservedSeats += used.reserved;
      lockedSeats += used.locked;
    }

    out.push({
      date: dateStr,
      totalCapacity,
      reservedSeats,
      lockedSeats,
      availableSeats: Math.max(0, totalCapacity - reservedSeats - lockedSeats),
    });
  }

  return out;
}

export async function getLocationsForDate(
  date: string,
  excludeSessionToken?: string
): Promise<LocationAvailability[]> {
  const db = await readDb();
  const nowMs = Date.now();
  return db.locations
    .filter((l) => l.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((loc) => {
      const { reserved, locked } = computeUsedSeats(
        db,
        date,
        loc.id,
        excludeSessionToken,
        nowMs
      );
      return {
        ...loc,
        reservedSeats: reserved,
        lockedSeats: locked,
        availableSeats: Math.max(0, loc.totalSeats - reserved - locked),
      };
    });
}

export async function acquireSeatLock(input: {
  sessionToken: string;
  customerName: string;
  customerPhone: string;
  reservationDate: string;
  locationId: string;
  seatCount: number;
}): Promise<{ lock: SeatLock; location: LocationGroup; lockMinutes: number }> {
  if (!isValidDateStr(input.reservationDate)) {
    throw new Error("Tanggal reservasi tidak valid.");
  }
  if (!Number.isInteger(input.seatCount) || input.seatCount < 1) {
    throw new Error("Jumlah kursi minimal 1.");
  }

  return mutateDb((db) => {
    const op = getOperationalStatus(db.settings);
    if (!op.isOpen) {
      throw new Error(op.message);
    }

    const nowMs = Date.now();
    purgeExpiredLocks(db, nowMs);

    const loc = db.locations.find(
      (l) => l.id === input.locationId && l.isActive
    );
    if (!loc) {
      throw new Error("Kelompok lokasi tidak ditemukan atau sudah tidak aktif.");
    }

    const { reserved, locked } = computeUsedSeats(
      db,
      input.reservationDate,
      input.locationId,
      input.sessionToken,
      nowMs
    );
    const available = Math.max(0, loc.totalSeats - reserved - locked);
    if (input.seatCount > available) {
      throw new Error(
        `Maaf, sisa kursi di ${loc.name} saat ini hanya ${available} kursi (sebagian sedang dikunci pelanggan lain).`
      );
    }

    // Replace any existing lock held by this same session token
    db.seatLocks = db.seatLocks.filter(
      (l) => l.sessionToken !== input.sessionToken
    );

    const lockMinutes = db.settings.lockMinutes || 10;
    const expiresAt = new Date(nowMs + lockMinutes * 60 * 1000).toISOString();
    const lock: SeatLock = {
      id: `lock-${crypto.randomUUID().slice(0, 8)}`,
      sessionToken: input.sessionToken,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      reservationDate: input.reservationDate,
      locationId: input.locationId,
      seatCount: input.seatCount,
      expiresAt,
      createdAt: new Date(nowMs).toISOString(),
    };

    db.seatLocks.push(lock);
    return { lock, location: loc, lockMinutes };
  });
}

export async function getActiveLockByToken(
  sessionToken: string
): Promise<(SeatLock & { locationName: string }) | null> {
  const db = await readDb();
  const nowMs = Date.now();
  const lock = db.seatLocks.find(
    (l) =>
      l.sessionToken === sessionToken &&
      new Date(l.expiresAt).getTime() > nowMs
  );
  if (!lock) return null;
  const loc = db.locations.find((l) => l.id === lock.locationId);
  return { ...lock, locationName: loc?.name ?? "Area Pilihan" };
}

export async function releaseSeatLock(sessionToken: string): Promise<void> {
  await mutateDb((db) => {
    purgeExpiredLocks(db);
    db.seatLocks = db.seatLocks.filter((l) => l.sessionToken !== sessionToken);
  });
}

export async function createReservationFromLock(input: {
  sessionToken: string;
  items: { menuItemId: string; quantity: number; notes?: string }[];
  dpAmount: number;
  bankTarget: string;
  senderName: string;
  paymentProofUrl: string;
  customerNote?: string;
}): Promise<Reservation> {
  return mutateDb((db) => {
    const op = getOperationalStatus(db.settings);
    if (!op.isOpen) {
      throw new Error(op.message);
    }

    const nowMs = Date.now();
    purgeExpiredLocks(db, nowMs);

    const lock = db.seatLocks.find((l) => l.sessionToken === input.sessionToken);
    if (!lock) {
      throw new Error(
        "Waktu penguncian kursi (10 menit) telah habis atau kursi belum dipilih. Silakan pilih ulang lokasi & kursi."
      );
    }

    const loc = db.locations.find((l) => l.id === lock.locationId);
    if (!loc) {
      throw new Error("Lokasi yang dipilih tidak tersedia.");
    }

    // Double check capacity just in case admin reduced totalSeats while locked
    const { reserved, locked } = computeUsedSeats(
      db,
      lock.reservationDate,
      lock.locationId,
      input.sessionToken,
      nowMs
    );
    const available = Math.max(0, loc.totalSeats - reserved - locked);
    if (lock.seatCount > available) {
      throw new Error(
        `Kapasitas ${loc.name} berubah. Sisa kursi saat ini: ${available}.`
      );
    }

    const validatedItems: ReservationMenuItem[] = [];
    for (const reqItem of input.items) {
      const qty = Math.floor(Number(reqItem.quantity));
      if (qty <= 0) continue;
      const menu = db.menuItems.find((m) => m.id === reqItem.menuItemId);
      if (!menu) continue;
      validatedItems.push({
        menuItemId: menu.id,
        category: menu.category,
        name: menu.name,
        price: menu.price,
        quantity: qty,
        notes: (reqItem.notes ?? "").trim().slice(0, 120),
      });
    }

    const subtotal = validatedItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    if (!Number.isFinite(input.dpAmount) || input.dpAmount <= 0) {
      throw new Error("Jumlah DP transfer harus lebih dari Rp 0.");
    }
    if (!input.paymentProofUrl) {
      throw new Error("Bukti transfer pembayaran wajib diunggah.");
    }

    let code = generateBookingCode(lock.reservationDate);
    while (db.reservations.some((r) => r.code === code)) {
      code = generateBookingCode(lock.reservationDate);
    }

    const nowIso = new Date(nowMs).toISOString();
    const reservation: Reservation = {
      id: `res-${crypto.randomUUID().slice(0, 10)}`,
      code,
      customerName: lock.customerName,
      customerPhone: lock.customerPhone,
      reservationDate: lock.reservationDate,
      locationId: lock.locationId,
      locationName: loc.name,
      seatCount: lock.seatCount,
      items: validatedItems,
      subtotal,
      dpAmount: Math.round(input.dpAmount),
      bankTarget: input.bankTarget.trim(),
      senderName: input.senderName.trim(),
      paymentProofUrl: input.paymentProofUrl,
      status: "pending",
      adminNote: "",
      customerNote: (input.customerNote ?? "").trim().slice(0, 300),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.reservations.unshift(reservation);
    db.seatLocks = db.seatLocks.filter((l) => l.sessionToken !== input.sessionToken);
    return reservation;
  });
}

export async function getReservationByCode(
  code: string
): Promise<Reservation | null> {
  const db = await readDb();
  const normalized = code.trim().toUpperCase();
  return db.reservations.find((r) => r.code.toUpperCase() === normalized) ?? null;
}

export interface ReservationHistorySummary {
  code: string;
  customerName: string;
  reservationDate: string;
  locationName: string;
  seatCount: number;
  dpAmount: number;
  subtotal: number;
  status: ReservationStatus;
  itemCount: number;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export async function getReservationSummariesByCodes(
  codes: string[]
): Promise<ReservationHistorySummary[]> {
  if (codes.length === 0) return [];
  const db = await readDb();
  const wanted = new Set(codes.map((c) => c.trim().toUpperCase()));

  return db.reservations
    .filter((r) => wanted.has(r.code.toUpperCase()))
    .map((r) => ({
      code: r.code,
      customerName: r.customerName,
      reservationDate: r.reservationDate,
      locationName: r.locationName,
      seatCount: r.seatCount,
      dpAmount: r.dpAmount,
      subtotal: r.subtotal,
      status: r.status,
      itemCount: r.items.reduce((sum, item) => sum + item.quantity, 0),
      adminNote: r.adminNote,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }))
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}

export async function updateReservationStatus(
  id: string,
  status: ReservationStatus,
  adminNote?: string
): Promise<Reservation> {
  return mutateDb((db) => {
    const idx = db.reservations.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error("Reservasi tidak ditemukan.");
    }
    db.reservations[idx] = {
      ...db.reservations[idx],
      status,
      adminNote:
        adminNote !== undefined
          ? adminNote.trim().slice(0, 300)
          : db.reservations[idx].adminNote,
      updatedAt: new Date().toISOString(),
    };
    return db.reservations[idx];
  });
}

export async function markReservationWaSent(
  id: string,
  kind: "reminder" | "thankyou"
): Promise<Reservation> {
  return mutateDb((db) => {
    const idx = db.reservations.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error("Reservasi tidak ditemukan.");
    }
    const nowIso = new Date().toISOString();
    db.reservations[idx] = {
      ...db.reservations[idx],
      ...(kind === "reminder"
        ? { reminderSentAt: db.reservations[idx].reminderSentAt || nowIso }
        : { thankYouSentAt: db.reservations[idx].thankYouSentAt || nowIso }),
      updatedAt: nowIso,
    };
    return db.reservations[idx];
  });
}

function resolveAdminReservationItems(
  db: LocalDbSchema,
  reqItems: { menuItemId: string; quantity: number; notes?: string }[],
  existingItems: ReservationMenuItem[] = []
): ReservationMenuItem[] {
  const out: ReservationMenuItem[] = [];
  for (const reqItem of reqItems) {
    const qty = Math.floor(Number(reqItem.quantity));
    if (qty <= 0) continue;

    const menu = db.menuItems.find((m) => m.id === reqItem.menuItemId);
    const prev = existingItems.find((e) => e.menuItemId === reqItem.menuItemId);

    if (!menu && !prev) continue;

    out.push({
      menuItemId: menu ? menu.id : prev!.menuItemId,
      category: menu ? menu.category : prev!.category,
      name: menu ? menu.name : prev!.name,
      price: menu ? menu.price : prev!.price,
      quantity: qty,
      notes: (reqItem.notes ?? "").trim().slice(0, 120),
    });
  }
  return out;
}

export async function createAdminManualReservation(input: {
  customerName: string;
  customerPhone: string;
  reservationDate: string;
  locationId: string;
  seatCount: number;
  items?: { menuItemId: string; quantity: number; notes?: string }[];
  dpAmount: number;
  bankTarget: string;
  senderName: string;
  status: ReservationStatus;
  customerNote?: string;
  adminNote?: string;
}): Promise<Reservation> {
  return mutateDb((db) => {
    const loc = db.locations.find((l) => l.id === input.locationId);
    if (!loc) {
      throw new Error("Kelompok lokasi tidak ditemukan.");
    }

    let code = generateBookingCode(input.reservationDate);
    while (db.reservations.some((r) => r.code === code)) {
      code = generateBookingCode(input.reservationDate);
    }

    const items = input.items
      ? resolveAdminReservationItems(db, input.items)
      : [];
    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

    const nowIso = new Date().toISOString();
    const reservation: Reservation = {
      id: `res-${crypto.randomUUID().slice(0, 10)}`,
      code,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      reservationDate: input.reservationDate,
      locationId: loc.id,
      locationName: loc.name,
      seatCount: Math.max(1, Math.floor(input.seatCount)),
      items,
      subtotal,
      dpAmount: Math.max(0, Math.round(input.dpAmount)),
      bankTarget: input.bankTarget.trim(),
      senderName: input.senderName.trim(),
      paymentProofUrl: "",
      status: input.status,
      adminNote: (input.adminNote ?? "Input manual admin").trim().slice(0, 300),
      customerNote: (input.customerNote ?? "").trim().slice(0, 300),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.reservations.unshift(reservation);
    return reservation;
  });
}

export async function updateAdminReservationDetails(
  id: string,
  patch: {
    customerName?: string;
    customerPhone?: string;
    reservationDate?: string;
    locationId?: string;
    seatCount?: number;
    items?: { menuItemId: string; quantity: number; notes?: string }[];
    dpAmount?: number;
    bankTarget?: string;
    senderName?: string;
    status?: ReservationStatus;
    customerNote?: string;
    adminNote?: string;
  }
): Promise<Reservation> {
  return mutateDb((db) => {
    const idx = db.reservations.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error("Reservasi tidak ditemukan.");
    }

    const current = db.reservations[idx];
    let locationId = current.locationId;
    let locationName = current.locationName;

    if (patch.locationId && patch.locationId !== current.locationId) {
      const loc = db.locations.find((l) => l.id === patch.locationId);
      if (!loc) throw new Error("Kelompok lokasi tidak ditemukan.");
      locationId = loc.id;
      locationName = loc.name;
    }

    const items =
      patch.items !== undefined
        ? resolveAdminReservationItems(db, patch.items, current.items)
        : current.items;
    const subtotal =
      patch.items !== undefined
        ? items.reduce((sum, i) => sum + i.price * i.quantity, 0)
        : current.subtotal;

    db.reservations[idx] = {
      ...current,
      customerName: patch.customerName?.trim() || current.customerName,
      customerPhone: patch.customerPhone?.trim() || current.customerPhone,
      reservationDate: patch.reservationDate || current.reservationDate,
      locationId,
      locationName,
      seatCount:
        patch.seatCount !== undefined
          ? Math.max(1, Math.floor(patch.seatCount))
          : current.seatCount,
      items,
      subtotal,
      dpAmount:
        patch.dpAmount !== undefined
          ? Math.max(0, Math.round(patch.dpAmount))
          : current.dpAmount,
      bankTarget:
        patch.bankTarget !== undefined
          ? patch.bankTarget.trim()
          : current.bankTarget,
      senderName:
        patch.senderName !== undefined
          ? patch.senderName.trim()
          : current.senderName,
      status: patch.status ?? current.status,
      customerNote:
        patch.customerNote !== undefined
          ? patch.customerNote.trim().slice(0, 300)
          : current.customerNote,
      adminNote:
        patch.adminNote !== undefined
          ? patch.adminNote.trim().slice(0, 300)
          : current.adminNote,
      updatedAt: new Date().toISOString(),
    };
    return db.reservations[idx];
  });
}

export async function deleteReservation(id: string): Promise<void> {
  await mutateDb((db) => {
    const exists = db.reservations.some((r) => r.id === id);
    if (!exists) {
      throw new Error("Reservasi tidak ditemukan.");
    }
    db.reservations = db.reservations.filter((r) => r.id !== id);
  });
}

export async function upsertLocation(
  data: Omit<LocationGroup, "id"> & { id?: string }
): Promise<LocationGroup> {
  return mutateDb((db) => {
    if (data.id) {
      const idx = db.locations.findIndex((l) => l.id === data.id);
      if (idx === -1) throw new Error("Lokasi tidak ditemukan.");
      db.locations[idx] = { ...data, id: data.id };
      return db.locations[idx];
    }
    const loc: LocationGroup = {
      ...data,
      id: `loc-${crypto.randomUUID().slice(0, 8)}`,
    };
    db.locations.push(loc);
    return loc;
  });
}

export async function deleteLocation(id: string): Promise<void> {
  await mutateDb((db) => {
    db.locations = db.locations.filter((l) => l.id !== id);
  });
}

export async function upsertMenuItem(
  data: Omit<MenuItem, "id"> & { id?: string }
): Promise<MenuItem> {
  return mutateDb((db) => {
    if (data.id) {
      const idx = db.menuItems.findIndex((m) => m.id === data.id);
      if (idx === -1) throw new Error("Menu tidak ditemukan.");
      db.menuItems[idx] = { ...data, id: data.id };
      return db.menuItems[idx];
    }
    const item: MenuItem = {
      ...data,
      id: `menu-${crypto.randomUUID().slice(0, 8)}`,
    };
    db.menuItems.push(item);
    return item;
  });
}

export async function deleteMenuItem(id: string): Promise<void> {
  await mutateDb((db) => {
    db.menuItems = db.menuItems.filter((m) => m.id !== id);
  });
}

export async function upsertPromoAsset(
  data: Omit<PromoAsset, "id" | "createdAt"> & { id?: string }
): Promise<PromoAsset> {
  return mutateDb((db) => {
    if (data.id) {
      const idx = db.promoAssets.findIndex((p) => p.id === data.id);
      if (idx === -1) throw new Error("Aset tidak ditemukan.");
      db.promoAssets[idx] = { ...db.promoAssets[idx], ...data, id: data.id };
      return db.promoAssets[idx];
    }
    const asset: PromoAsset = {
      ...data,
      id: `promo-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    db.promoAssets.unshift(asset);
    return asset;
  });
}

export async function deletePromoAsset(id: string): Promise<void> {
  await mutateDb((db) => {
    db.promoAssets = db.promoAssets.filter((p) => p.id !== id);
  });
}

export async function upsertBankAccount(
  data: Omit<BankAccount, "id"> & { id?: string }
): Promise<BankAccount> {
  return mutateDb((db) => {
    if (data.id) {
      const idx = db.bankAccounts.findIndex((b) => b.id === data.id);
      if (idx === -1) throw new Error("Rekening tidak ditemukan.");
      db.bankAccounts[idx] = { ...data, id: data.id };
      return db.bankAccounts[idx];
    }
    const bank: BankAccount = {
      ...data,
      id: `bank-${crypto.randomUUID().slice(0, 8)}`,
    };
    db.bankAccounts.push(bank);
    return bank;
  });
}

export async function deleteBankAccount(id: string): Promise<void> {
  await mutateDb((db) => {
    db.bankAccounts = db.bankAccounts.filter((b) => b.id !== id);
  });
}

export async function updateSettings(
  patch: Partial<RestaurantSettings>
): Promise<RestaurantSettings> {
  return mutateDb((db) => {
    db.settings = { ...db.settings, ...patch };
    return db.settings;
  });
}

export async function recordBackupLog(log: Omit<BackupLog, "id" | "createdAt">) {
  return mutateDb((db) => {
    // Idempotency guard for Vercel Schedules executionId
    if (
      log.executionId &&
      db.backupLogs.some((b) => b.executionId === log.executionId)
    ) {
      return null;
    }
    const entry: BackupLog = {
      ...log,
      id: `bkp-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    db.backupLogs.unshift(entry);
    db.backupLogs = db.backupLogs.slice(0, 60);
    return entry;
  });
}
