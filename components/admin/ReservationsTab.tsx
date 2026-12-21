"use client";

import { useMemo, useState } from "react";
import {
  Bell,
  Check,
  CheckCircle2,
  Coffee,
  ExternalLink,
  Eye,
  Heart,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Utensils,
  X,
  XCircle,
} from "lucide-react";
import {
  buildAdminReminderWaUrl,
  buildAdminThankYouWaUrl,
  formatRupiah,
  getStatusLabel,
} from "@/lib/format";
import { formatDateTimeWib, formatTanggalId } from "@/lib/time";
import type {
  BankAccount,
  LocationGroup,
  MenuCategory,
  MenuItem,
  Reservation,
  ReservationMenuItem,
  ReservationStatus,
} from "@/lib/types";

interface ReservationsTabProps {
  reservations: Reservation[];
  locations: LocationGroup[];
  bankAccounts: BankAccount[];
  menuItems: MenuItem[];
  todayWib: string;
  restaurantName: string;
  onRefresh: () => Promise<void>;
}

interface ReservationFormState {
  id: string;
  customerName: string;
  customerPhone: string;
  reservationDate: string;
  locationId: string;
  seatCount: number;
  dpAmount: number;
  bankTarget: string;
  senderName: string;
  status: ReservationStatus;
  customerNote: string;
  adminNote: string;
}

export default function ReservationsTab({
  reservations,
  locations,
  bankAccounts,
  menuItems,
  todayWib,
  restaurantName,
  onRefresh,
}: ReservationsTabProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | ReservationStatus>("all");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [proofModal, setProofModal] = useState<Reservation | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Create / Edit CRUD modal state (including Menu Editing!)
  const [formOpen, setFormOpen] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [menuTabDraft, setMenuTabDraft] = useState<MenuCategory>("makanan");
  const [menuSearchDraft, setMenuSearchDraft] = useState("");
  const [legacyMenuItems, setLegacyMenuItems] = useState<ReservationMenuItem[]>(
    []
  );
  const [menuDraft, setMenuDraft] = useState<
    Record<string, { quantity: number; notes: string }>
  >({});
  const [form, setForm] = useState<ReservationFormState>({
    id: "",
    customerName: "",
    customerPhone: "",
    reservationDate: todayWib,
    locationId: locations[0]?.id ?? "",
    seatCount: 2,
    dpAmount: 100000,
    bankTarget: bankAccounts[0]
      ? `${bankAccounts[0].bankName} - ${bankAccounts[0].accountNumber}`
      : "",
    senderName: "",
    status: "confirmed",
    customerNote: "",
    adminNote: "",
  });

  // Combined catalog for menu editing (active catalog + any legacy item already in the order)
  const editableMenuCatalog = useMemo(() => {
    const map = new Map<
      string,
      { id: string; category: MenuCategory; name: string; price: number; isLegacy?: boolean }
    >();
    for (const m of menuItems) {
      map.set(m.id, {
        id: m.id,
        category: m.category,
        name: m.name,
        price: m.price,
      });
    }
    for (const old of legacyMenuItems) {
      if (!map.has(old.menuItemId)) {
        map.set(old.menuItemId, {
          id: old.menuItemId,
          category: old.category,
          name: old.name,
          price: old.price,
          isLegacy: true,
        });
      }
    }
    return Array.from(map.values());
  }, [menuItems, legacyMenuItems]);

  const draftSubtotal = useMemo(() => {
    let total = 0;
    for (const item of editableMenuCatalog) {
      const entry = menuDraft[item.id];
      if (entry && entry.quantity > 0) {
        total += item.price * entry.quantity;
      }
    }
    return total;
  }, [editableMenuCatalog, menuDraft]);

  const draftTotalQty = useMemo(() => {
    return Object.values(menuDraft).reduce((s, e) => s + (e.quantity || 0), 0);
  }, [menuDraft]);

  const visibleDraftMenu = useMemo(() => {
    const q = menuSearchDraft.trim().toLowerCase();
    return editableMenuCatalog.filter((item) => {
      if (item.category !== menuTabDraft) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [editableMenuCatalog, menuTabDraft, menuSearchDraft]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (dateFilter && r.reservationDate !== dateFilter) return false;
      if (
        q &&
        !r.customerName.toLowerCase().includes(q) &&
        !r.customerPhone.toLowerCase().includes(q) &&
        !r.code.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reservations, statusFilter, search, dateFilter]);

  const stats = useMemo(() => {
    const pending = reservations.filter((r) => r.status === "pending").length;
    const confirmedList = reservations.filter((r) => r.status === "confirmed");
    const cancelled = reservations.filter((r) => r.status === "cancelled").length;
    const activeSeats = reservations
      .filter((r) => r.status !== "cancelled")
      .reduce((s, r) => s + r.seatCount, 0);
    const confirmedDp = confirmedList.reduce((s, r) => s + r.dpAmount, 0);
    return {
      all: reservations.length,
      pending,
      confirmed: confirmedList.length,
      cancelled,
      activeSeats,
      confirmedDp,
    };
  }, [reservations]);

  const updateDraftQty = (menuItemId: string, delta: number) => {
    setMenuDraft((prev) => {
      const current = prev[menuItemId] ?? { quantity: 0, notes: "" };
      const nextQty = Math.max(0, current.quantity + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[menuItemId];
        return copy;
      }
      return { ...prev, [menuItemId]: { ...current, quantity: nextQty } };
    });
  };

  const updateDraftNote = (menuItemId: string, notes: string) => {
    setMenuDraft((prev) => {
      const current = prev[menuItemId];
      if (!current) return prev;
      return { ...prev, [menuItemId]: { ...current, notes } };
    });
  };

  const handleOpenCreate = () => {
    setFormError("");
    setMenuTabDraft("makanan");
    setMenuSearchDraft("");
    setLegacyMenuItems([]);
    setMenuDraft({});
    setForm({
      id: "",
      customerName: "",
      customerPhone: "",
      reservationDate: todayWib,
      locationId: locations[0]?.id ?? "",
      seatCount: 2,
      dpAmount: 100000,
      bankTarget: bankAccounts[0]
        ? `${bankAccounts[0].bankName} - ${bankAccounts[0].accountNumber}`
        : "",
      senderName: "",
      status: "confirmed",
      customerNote: "",
      adminNote: "Input manual admin",
    });
    setFormOpen(true);
  };

  const handleOpenEdit = (res: Reservation) => {
    setFormError("");
    setMenuTabDraft("makanan");
    setMenuSearchDraft("");
    const nextDraft: Record<string, { quantity: number; notes: string }> = {};
    for (const item of res.items) {
      nextDraft[item.menuItemId] = {
        quantity: item.quantity,
        notes: item.notes || "",
      };
    }
    setLegacyMenuItems(res.items);
    setMenuDraft(nextDraft);
    setForm({
      id: res.id,
      customerName: res.customerName,
      customerPhone: res.customerPhone,
      reservationDate: res.reservationDate,
      locationId: res.locationId,
      seatCount: res.seatCount,
      dpAmount: res.dpAmount,
      bankTarget: res.bankTarget,
      senderName: res.senderName,
      status: res.status,
      customerNote: res.customerNote,
      adminNote: res.adminNote,
    });
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setSavingForm(true);
    try {
      const items = Object.entries(menuDraft)
        .filter(([, val]) => val.quantity > 0)
        .map(([menuItemId, val]) => ({
          menuItemId,
          quantity: val.quantity,
          notes: val.notes,
        }));

      const payload = {
        customerName: form.customerName,
        customerPhone: form.customerPhone,
        reservationDate: form.reservationDate,
        locationId: form.locationId,
        seatCount: Number(form.seatCount),
        items,
        dpAmount: Number(form.dpAmount),
        bankTarget: form.bankTarget,
        senderName: form.senderName,
        status: form.status,
        customerNote: form.customerNote,
        adminNote: form.adminNote,
      };

      const url = form.id
        ? `/api/admin/reservations/${form.id}`
        : "/api/admin/reservations";
      const res = await fetch(url, {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan reservasi.");
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan reservasi."
      );
    } finally {
      setSavingForm(false);
    }
  };

  const handleStatusChange = async (
    id: string,
    status: ReservationStatus,
    adminNote?: string
  ) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/admin/reservations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, adminNote }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        alert(err.error || "Gagal memperbarui status.");
        return;
      }
      setProofModal(null);
      setNoteDraft("");
      await onRefresh();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSendWaAndDisable = async (
    res: Reservation,
    kind: "reminder" | "thankyou"
  ) => {
    if (kind === "reminder" && res.reminderSentAt) return;
    if (kind === "thankyou" && res.thankYouSentAt) return;

    const url =
      kind === "reminder"
        ? buildAdminReminderWaUrl(res, restaurantName)
        : buildAdminThankYouWaUrl(res, restaurantName);

    window.open(url, "_blank", "noopener,noreferrer");

    setUpdatingId(res.id);
    try {
      await fetch(`/api/admin/reservations/${res.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          kind === "reminder"
            ? { markReminderSent: true }
            : { markThankYouSent: true }
        ),
      });
      await onRefresh();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (res: Reservation) => {
    if (
      !confirm(
        `Hapus permanen pesanan ${res.code} atas nama "${res.customerName}"?`
      )
    ) {
      return;
    }
    setUpdatingId(res.id);
    try {
      const resp = await fetch(`/api/admin/reservations/${res.id}`, {
        method: "DELETE",
      });
      if (!resp.ok) {
        const err = (await resp.json()) as { error?: string };
        alert(err.error || "Gagal menghapus pesanan.");
        return;
      }
      await onRefresh();
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#17211d] tracking-tight">
            Validasi Pesanan Masuk
          </h2>
          <p className="text-xs sm:text-sm text-[#586760] mt-1">
            Kelola CRUD reservasi, cek bukti TF, kirim Reminder Hari-H & Ucapan Terima Kasih via WA (otomatis nonaktif setelah dikirim).
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="btn-emerald h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Tambah Pesanan
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-[#e6dfd3] rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-[#5c6b64]">Menunggu Validasi</p>
          <p className="text-xl font-bold text-amber-700 mt-0.5">{stats.pending}</p>
        </div>
        <div className="bg-white border border-[#dce6e0] rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-emerald-700">Terkonfirmasi</p>
          <p className="text-xl font-bold text-emerald-700 mt-0.5">{stats.confirmed}</p>
        </div>
        <div className="bg-white border border-[#e6dfd3] rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-[#5c6b64]">Kursi Aktif</p>
          <p className="text-xl font-bold text-[#0f4c3a] mt-0.5">{stats.activeSeats}</p>
        </div>
        <div className="bg-white border border-[#efe2cc] rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-[#8a5e1e]">DP Terkonfirmasi</p>
          <p className="text-base sm:text-lg font-bold text-[#8a5e1e] mt-0.5 truncate">
            {formatRupiah(stats.confirmedDp)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#e6dfd3] rounded-2xl p-4 space-y-3">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: "all", label: `Semua (${stats.all})` },
            { id: "pending", label: `Menunggu (${stats.pending})` },
            { id: "confirmed", label: `Terkonfirmasi (${stats.confirmed})` },
            { id: "cancelled", label: `Dibatalkan (${stats.cancelled})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id as typeof statusFilter)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold shrink-0 transition ${
                statusFilter === f.id
                  ? "bg-[#0f4c3a] text-white"
                  : "bg-[#f4f1eb] text-[#5c6b64]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="h-4 w-4 text-[#8d9993] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama pelanggan, no. HP, atau kode booking..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs focus:outline-none focus:border-[#0f4c3a]"
            />
          </div>
          <div className="flex gap-1.5">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="flex-1 h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs focus:outline-none focus:border-[#0f4c3a]"
            />
            {dateFilter ? (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                className="h-10 px-2.5 rounded-xl bg-[#f4f1eb] text-[#5c6b64] text-xs"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Reservation Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#e6dfd3] rounded-2xl p-10 text-center text-sm text-[#5c6b64]">
          Tidak ada pesanan yang sesuai filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((res) => {
            const makanan = res.items.filter((i) => i.category === "makanan");
            const minuman = res.items.filter((i) => i.category === "minuman");
            const badgeClass =
              res.status === "confirmed"
                ? "bg-emerald-100 text-emerald-800"
                : res.status === "cancelled"
                  ? "bg-rose-100 text-rose-800"
                  : "bg-amber-100 text-amber-800";

            const reminderSent = Boolean(res.reminderSentAt);
            const thankYouSent = Boolean(res.thankYouSentAt);

            return (
              <div
                key={res.id}
                className="bg-white border border-[#e6dfd3] rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[#0f4c3a] bg-[#e8f1ed] px-2.5 py-0.5 rounded-full">
                        {res.code}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}`}>
                        {getStatusLabel(res.status)}
                      </span>
                      {res.reservationDate === todayWib &&
                      res.status !== "cancelled" ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#fbf6ee] text-[#8a5e1e] border border-[#e7d6b8]">
                          HARI-H
                        </span>
                      ) : null}
                    </div>
                    <h3 className="text-base font-bold text-[#1a2420] mt-1.5">
                      {res.customerName}
                    </h3>
                    <p className="text-xs text-[#5c6b64]">
                      {res.customerPhone} · Dipesan {formatDateTimeWib(res.createdAt)}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs text-[#5c6b64]">DP Ditransfer</p>
                    <p className="text-lg font-bold text-[#0f4c3a]">
                      {formatRupiah(res.dpAmount)}
                    </p>
                    <p className="text-[11px] text-[#7a8680]">
                      dari estimasi {formatRupiah(res.subtotal)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-[#faf8f4] rounded-xl p-3 border border-[#ede7dc]">
                  <div>
                    <span className="text-[#7a8680] block">Tanggal</span>
                    <span className="font-semibold text-[#1a2420]">
                      {formatTanggalId(res.reservationDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#7a8680] block">Lokasi & Kursi</span>
                    <span className="font-semibold text-[#1a2420]">
                      {res.locationName} ({res.seatCount} kursi)
                    </span>
                  </div>
                  <div>
                    <span className="text-[#7a8680] block">Bank Tujuan / Pengirim</span>
                    <span className="font-semibold text-[#1a2420]">
                      {res.bankTarget || "-"}
                      {res.senderName ? ` (${res.senderName})` : ""}
                    </span>
                  </div>
                </div>

                {(makanan.length > 0 || minuman.length > 0) ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {makanan.length > 0 ? (
                      <div className="rounded-xl border border-[#efe2cc] bg-[#fbf6ee]/60 p-2.5">
                        <p className="font-bold text-[#8a5e1e] inline-flex items-center gap-1 mb-1">
                          <Utensils className="h-3 w-3" /> Makanan
                        </p>
                        <ul className="space-y-0.5 text-[#1a2420]">
                          {makanan.map((m) => (
                            <li key={m.menuItemId}>
                              • {m.name} ×{m.quantity}
                              {m.notes ? ` (${m.notes})` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {minuman.length > 0 ? (
                      <div className="rounded-xl border border-[#dce6e0] bg-[#f4f7f5]/80 p-2.5">
                        <p className="font-bold text-[#0f4c3a] inline-flex items-center gap-1 mb-1">
                          <Coffee className="h-3 w-3" /> Minuman
                        </p>
                        <ul className="space-y-0.5 text-[#1a2420]">
                          {minuman.map((m) => (
                            <li key={m.menuItemId}>
                              • {m.name} ×{m.quantity}
                              {m.notes ? ` (${m.notes})` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {res.customerNote || res.adminNote ? (
                  <div className="text-xs space-y-1">
                    {res.customerNote ? (
                      <p className="text-[#5c6b64]">
                        <strong>Catatan Pelanggan:</strong> {res.customerNote}
                      </p>
                    ) : null}
                    {res.adminNote ? (
                      <p className="text-[#0f4c3a]">
                        <strong>Catatan Admin:</strong> {res.adminNote}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {/* Row 1: Validation & CRUD Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#efe9de]">
                  <button
                    type="button"
                    onClick={() => {
                      setProofModal(res);
                      setNoteDraft(res.adminNote || "");
                    }}
                    className="h-9 px-3 rounded-xl bg-[#f4f1eb] hover:bg-[#e8e1d5] text-[#1a2420] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Cek Bukti TF
                  </button>

                  {res.status !== "confirmed" ? (
                    <button
                      type="button"
                      disabled={updatingId === res.id}
                      onClick={() =>
                        void handleStatusChange(
                          res.id,
                          "confirmed",
                          "Pembayaran DP terverifikasi"
                        )
                      }
                      className="h-9 px-3.5 rounded-xl bg-[#0f4c3a] hover:bg-[#0a3629] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Konfirmasi
                    </button>
                  ) : null}

                  {res.status !== "cancelled" ? (
                    <button
                      type="button"
                      disabled={updatingId === res.id}
                      onClick={() => {
                        setProofModal(res);
                        setNoteDraft(res.adminNote || "");
                      }}
                      className="h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 border border-rose-200 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Batalkan
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(res)}
                    className="h-9 px-3 rounded-xl border border-[#dcd4c6] hover:bg-[#f4f1eb] text-[#1a2420] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit / Menu
                  </button>

                  <button
                    type="button"
                    disabled={updatingId === res.id}
                    onClick={() => void handleDelete(res)}
                    className="h-9 w-9 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center border border-rose-100 disabled:opacity-50"
                    aria-label="Hapus reservasi"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  <a
                    href={`/bukti/${encodeURIComponent(res.code)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl border border-[#dcd4c6] text-[#5c6b64] hover:text-[#1a2420] text-xs font-medium inline-flex items-center gap-1 ml-auto"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Bukti
                  </a>
                </div>

                {/* Row 2: One-time WA Reminder Hari-H & Ucapan Terima Kasih (auto-disabled once sent) */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={reminderSent || updatingId === res.id}
                    onClick={() => void handleSendWaAndDisable(res, "reminder")}
                    className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                      reminderSent
                        ? "bg-[#eef2f0] text-[#7a8680] border border-[#dce4e0] cursor-not-allowed"
                        : "bg-[#16a34a] hover:bg-[#15803d] text-white"
                    }`}
                  >
                    {reminderSent ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Reminder Hari-H Terkirim ({formatDateTimeWib(res.reminderSentAt!)})
                      </>
                    ) : (
                      <>
                        <Bell className="h-3.5 w-3.5" />
                        Kirim Reminder Hari-H (WA)
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={thankYouSent || updatingId === res.id}
                    onClick={() => void handleSendWaAndDisable(res, "thankyou")}
                    className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                      thankYouSent
                        ? "bg-[#eef2f0] text-[#7a8680] border border-[#dce4e0] cursor-not-allowed"
                        : "bg-[#c48f45] hover:bg-[#a97934] text-white"
                    }`}
                  >
                    {thankYouSent ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Terima Kasih Terkirim ({formatDateTimeWib(res.thankYouSentAt!)})
                      </>
                    ) : (
                      <>
                        <Heart className="h-3.5 w-3.5" />
                        Ucapan Terima Kasih (WA)
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Pesanan Manual */}
      {formOpen ? (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveForm}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[92dvh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e6dfd3]">
              <h3 className="font-bold text-base text-[#1a2420]">
                {form.id ? "Edit Detail Reservasi" : "Tambah Reservasi Manual"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="h-8 w-8 rounded-full bg-[#f4f1eb] flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {formError ? (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-rose-700 font-medium">
                  {formError}
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Nama Pelanggan *</label>
                  <input
                    type="text"
                    required
                    value={form.customerName}
                    onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">No. HP / WA *</label>
                  <input
                    type="text"
                    required
                    value={form.customerPhone}
                    onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={form.reservationDate}
                    onChange={(e) =>
                      setForm({ ...form, reservationDate: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Kelompok Tempat *</label>
                  <select
                    required
                    value={form.locationId}
                    onChange={(e) => setForm({ ...form, locationId: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                  >
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} ({loc.totalSeats} kursi)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Jumlah Kursi *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={form.seatCount}
                    onChange={(e) =>
                      setForm({ ...form, seatCount: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Nominal DP (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.dpAmount}
                    onChange={(e) =>
                      setForm({ ...form, dpAmount: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Bank Tujuan</label>
                  <input
                    type="text"
                    value={form.bankTarget}
                    onChange={(e) => setForm({ ...form, bankTarget: e.target.value })}
                    placeholder="BCA - 5270881234 / Tunai"
                    className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as ReservationStatus,
                      })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                  >
                    <option value="confirmed">Terkonfirmasi</option>
                    <option value="pending">Menunggu Validasi</option>
                    <option value="cancelled">Dibatalkan</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Nama Pengirim</label>
                <input
                  type="text"
                  value={form.senderName}
                  onChange={(e) => setForm({ ...form, senderName: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Catatan Pelanggan</label>
                <input
                  type="text"
                  value={form.customerNote}
                  onChange={(e) =>
                    setForm({ ...form, customerNote: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Catatan Admin</label>
                <input
                  type="text"
                  value={form.adminNote}
                  onChange={(e) => setForm({ ...form, adminNote: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                />
              </div>

              {/* Editor Menu Pesanan (Makanan & Minuman) */}
              <div className="pt-3 border-t border-[#e6dfd3] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-[#0f4c3a]">
                      Menu Pesanan ({draftTotalQty} item)
                    </p>
                    <p className="text-[11px] text-[#5c6b64]">
                      Tambah, kurangi, atau ubah catatan menu langsung di sini.
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-[#5c6b64]">Estimasi Subtotal</p>
                    <p className="text-sm font-bold text-[#0f4c3a]">
                      {formatRupiah(draftSubtotal)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#ece6db]">
                  <button
                    type="button"
                    onClick={() => setMenuTabDraft("makanan")}
                    className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 ${
                      menuTabDraft === "makanan"
                        ? "bg-white text-[#0f4c3a] shadow-xs"
                        : "text-[#5c6b64]"
                    }`}
                  >
                    <Utensils className="h-3.5 w-3.5" />
                    Makanan
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuTabDraft("minuman")}
                    className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 ${
                      menuTabDraft === "minuman"
                        ? "bg-white text-[#0f4c3a] shadow-xs"
                        : "text-[#5c6b64]"
                    }`}
                  >
                    <Coffee className="h-3.5 w-3.5" />
                    Minuman
                  </button>
                </div>

                <input
                  type="text"
                  value={menuSearchDraft}
                  onChange={(e) => setMenuSearchDraft(e.target.value)}
                  placeholder="Cari nama menu..."
                  className="w-full h-9 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs"
                />

                <div className="max-h-60 overflow-y-auto space-y-2 pr-0.5">
                  {visibleDraftMenu.length === 0 ? (
                    <p className="text-center text-[#7a8680] py-4">
                      Menu tidak ditemukan.
                    </p>
                  ) : (
                    visibleDraftMenu.map((item) => {
                      const entry = menuDraft[item.id];
                      const qty = entry?.quantity ?? 0;
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-2.5 space-y-2 ${
                            qty > 0
                              ? "border-[#0f4c3a] bg-[#f4f7f5]"
                              : "border-[#e6dfd3] bg-[#faf8f4]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#1a2420] truncate">
                                {item.name}
                                {item.isLegacy ? (
                                  <span className="ml-1 text-[10px] text-amber-700">
                                    (arsip)
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-[11px] font-semibold text-[#0f4c3a]">
                                {formatRupiah(item.price)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateDraftQty(item.id, -1)}
                                disabled={qty === 0}
                                className="h-7 w-7 rounded-lg bg-white border border-[#dcd4c6] flex items-center justify-center disabled:opacity-40"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-6 text-center font-bold text-[#0f4c3a]">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateDraftQty(item.id, 1)}
                                className="h-7 w-7 rounded-lg bg-[#0f4c3a] text-white flex items-center justify-center"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          {qty > 0 ? (
                            <input
                              type="text"
                              value={entry?.notes ?? ""}
                              onChange={(e) =>
                                updateDraftNote(item.id, e.target.value)
                              }
                              placeholder="Catatan menu (mis. pedas sedang, less sugar)..."
                              className="w-full h-8 px-2.5 rounded-lg bg-white border border-[#dcd4c6] text-[11px]"
                            />
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={savingForm}
                  className="h-10 px-5 rounded-xl bg-[#0f4c3a] text-white font-semibold disabled:opacity-50"
                >
                  {savingForm ? "Menyimpan..." : "Simpan Reservasi"}
                </button>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-10 px-4 rounded-xl bg-[#f4f1eb] text-[#5c6b64] font-semibold"
                >
                  Batal
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : null}

      {/* Modal Cek Bukti Transfer & Validasi / Batalkan */}
      {proofModal ? (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92dvh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e6dfd3]">
              <div>
                <h3 className="font-bold text-base text-[#1a2420]">
                  Validasi Transfer — {proofModal.code}
                </h3>
                <p className="text-xs text-[#5c6b64]">
                  {proofModal.customerName} · DP {formatRupiah(proofModal.dpAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofModal(null)}
                className="h-8 w-8 rounded-full bg-[#f4f1eb] flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {proofModal.paymentProofUrl ? (
                <img
                  src={proofModal.paymentProofUrl}
                  alt="Bukti Transfer"
                  className="w-full max-h-96 object-contain rounded-2xl border border-[#e6dfd3] bg-[#faf8f4]"
                />
              ) : (
                <p className="text-sm text-center text-[#5c6b64] py-8">
                  Tidak ada gambar bukti transfer (pesanan input manual).
                </p>
              )}

              <div className="text-xs bg-[#faf8f4] rounded-xl p-3 border border-[#e6dfd3] space-y-1">
                <p>
                  <strong>Bank Tujuan:</strong> {proofModal.bankTarget || "-"}
                </p>
                <p>
                  <strong>Nama Pengirim:</strong> {proofModal.senderName || "-"}
                </p>
                <p>
                  <strong>Nominal DP:</strong> {formatRupiah(proofModal.dpAmount)}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1a2420]">
                  Catatan Validasi / Alasan Pembatalan
                </label>
                <textarea
                  rows={2}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Contoh: Mutasi BCA masuk Rp 250.000 / Transfer belum masuk..."
                  className="w-full px-3 py-2 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs focus:outline-none focus:border-[#0f4c3a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={updatingId === proofModal.id}
                  onClick={() =>
                    void handleStatusChange(
                      proofModal.id,
                      "cancelled",
                      noteDraft || "Pembayaran tidak valid / dibatalkan admin"
                    )
                  }
                  className="h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  Batalkan Pesanan
                </button>
                <button
                  type="button"
                  disabled={updatingId === proofModal.id}
                  onClick={() =>
                    void handleStatusChange(
                      proofModal.id,
                      "confirmed",
                      noteDraft || "Pembayaran DP terverifikasi"
                    )
                  }
                  className="h-11 rounded-xl bg-[#0f4c3a] hover:bg-[#0a3629] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Konfirmasi Lunas DP
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
