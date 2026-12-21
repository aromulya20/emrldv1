"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Coffee,
  Copy,
  FileText,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  Minus,
  Plus,
  Search,
  Sparkles,
  Tag,
  Users,
  Utensils,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { parseJsonSafe, uploadImageToServer } from "@/lib/image-client";
import { isPdfAsset } from "@/lib/security";
import { formatTanggalId, formatTanggalPendek } from "@/lib/time";
import type {
  BankAccount,
  DateQuotaSummary,
  LocationAvailability,
  MenuItem,
  OperationalStatus,
  PromoAsset,
  Reservation,
  SeatLock,
} from "@/lib/types";
import SiteFooter from "@/components/SiteFooter";
import ClosedScreen from "./ClosedScreen";
import PromoGalleryModal from "./PromoGalleryModal";
import ReceiptView from "./ReceiptView";

interface BootstrapData {
  settings: {
    restaurantName: string;
    tagline: string;
    address: string;
    adminWhatsapp: string;
    minDpPercent: number;
    openHourWib: number;
    closeHourWib: number;
    lockMinutes: number;
  };
  operational: OperationalStatus;
  bankAccounts: BankAccount[];
  promoAssets: PromoAsset[];
  menuItems: MenuItem[];
  locationsCount: number;
  totalSeats: number;
}

interface ReservationFlowProps {
  initialData: BootstrapData;
  todayWib: string;
}

type Step = 1 | 2 | 3 | 4 | 5 | 6;
// Step mapping:
// 1 = Welcome / Landing (tanpa login)
// 2 = Data Diri (Nama & No HP)
// 3 = Pilih Tanggal & Lihat Sisa Kuota
// 4 = Pilih Kelompok Lokasi & Jumlah Kursi (lalu lock 10 menit!)
// 5 = Pilih Menu (Makanan & Minuman + Buku Menu/Poster Diskon)
// 6 = Metode Pembayaran (Rekening + Jumlah DP + Upload Bukti TF) -> redirect /bukti/[code]

const STEP_LABELS: Record<Step, string> = {
  1: "Beranda",
  2: "Data Diri",
  3: "Tanggal",
  4: "Lokasi",
  5: "Menu",
  6: "Pembayaran",
};

function getOrCreateSessionToken(): string {
  const key = "emerald_res_session_v1";
  try {
    let tok = window.sessionStorage.getItem(key);
    if (!tok) {
      tok = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(key, tok);
    }
    return tok;
  } catch {
    return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export default function ReservationFlow({
  initialData,
  todayWib,
}: ReservationFlowProps) {
  const router = useRouter();
  const { settings, bankAccounts, promoAssets, menuItems } = initialData;
  const [operational, setOperational] = useState<OperationalStatus>(
    initialData.operational
  );

  const [step, setStep] = useState<Step>(1);
  const [sessionToken, setSessionToken] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 1 lookup code
  const [lookupCode, setLookupCode] = useState("");
  const [showPromoModal, setShowPromoModal] = useState<
    null | "all" | "menu_book" | "discount_poster"
  >(null);

  // Step 2 customer profile
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  // Step 3 dates
  const [dateQuotas, setDateQuotas] = useState<DateQuotaSummary[]>([]);
  const [loadingDates, setLoadingDates] = useState(false);
  const [selectedDate, setSelectedDate] = useState("");

  // Step 4 locations & lock
  const [locations, setLocations] = useState<LocationAvailability[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [selectedLocationId, setSelectedLocationId] = useState("");
  const [seatCount, setSeatCount] = useState(2);
  const [locking, setLocking] = useState(false);
  const [activeLock, setActiveLock] = useState<
    (SeatLock & { locationName: string }) | null
  >(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  // Step 5 menu selection
  const [menuTab, setMenuTab] = useState<"makanan" | "minuman">("makanan");
  const [cart, setCart] = useState<
    Record<string, { quantity: number; notes: string }>
  >({});

  // Step 6 payment
  const [selectedBank, setSelectedBank] = useState(
    bankAccounts[0]
      ? `${bankAccounts[0].bankName} - ${bankAccounts[0].accountNumber}`
      : ""
  );
  const [copiedBankId, setCopiedBankId] = useState<string | null>(null);
  const [dpAmountInput, setDpAmountInput] = useState("");
  const [senderName, setSenderName] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [proofPreview, setProofPreview] = useState("");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedReservation, setSubmittedReservation] =
    useState<Reservation | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fallbackSessionRef = useRef("");
  const previewObjectUrlRef = useRef("");

  const resolveSessionToken = useCallback(() => {
    if (sessionToken) return sessionToken;
    if (fallbackSessionRef.current) return fallbackSessionRef.current;
    const tok = getOrCreateSessionToken();
    fallbackSessionRef.current = tok;
    setSessionToken(tok);
    return tok;
  }, [sessionToken]);

  useEffect(() => {
    const tok = getOrCreateSessionToken();
    fallbackSessionRef.current = tok;
    setSessionToken(tok);
  }, []);

  // Re-check operational hours every 30s so customers leaving page open past 22:00 WIB are blocked immediately
  useEffect(() => {
    const checkOp = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/bootstrap", { cache: "no-store" });
        const { data } = await parseJsonSafe<{ operational?: OperationalStatus }>(
          res
        );
        if (data?.operational) {
          setOperational(data.operational);
        }
      } catch {
        // Ignore transient network hiccup
      }
    };
    const timer = setInterval(() => void checkOp(), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (errorMsg) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [errorMsg]);

  useEffect(() => {
    return () => {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
    };
  }, []);

  // Countdown timer for the 10-minute seat lock
  useEffect(() => {
    if (!activeLock) {
      setRemainingSeconds(0);
      return;
    }

    const updateTimer = () => {
      const diff = Math.floor(
        (new Date(activeLock.expiresAt).getTime() - Date.now()) / 1000
      );
      if (diff <= 0) {
        setRemainingSeconds(0);
        setActiveLock(null);
        setStep(4);
        setErrorMsg(
          "Waktu penguncian kursi (10 menit) telah habis. Silakan pilih kembali area & jumlah kursi."
        );
      } else {
        setRemainingSeconds(diff);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeLock]);

  const fetchDateQuotas = useCallback(async () => {
    setLoadingDates(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        start: todayWib,
        days: "14",
        ...(sessionToken ? { sessionToken } : {}),
      });
      const res = await fetch(`/api/availability?${qs.toString()}`, {
        cache: "no-store",
      });
      const { data } = await parseJsonSafe<{
        quotas?: DateQuotaSummary[];
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(data?.error || "Gagal memuat kuota tanggal.");
      }
      setDateQuotas(data?.quotas ?? []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat data tanggal."
      );
    } finally {
      setLoadingDates(false);
    }
  }, [todayWib, sessionToken]);

  const fetchLocations = useCallback(
    async (dateStr: string) => {
      setLoadingLocations(true);
      setErrorMsg(null);
      try {
        const qs = new URLSearchParams({
          date: dateStr,
          ...(sessionToken ? { sessionToken } : {}),
        });
        const res = await fetch(`/api/locations?${qs.toString()}`, {
          cache: "no-store",
        });
        const { data } = await parseJsonSafe<{
          locations?: LocationAvailability[];
          error?: string;
        }>(res);
        if (!res.ok) throw new Error(data?.error || "Gagal memuat lokasi.");
        setLocations(data?.locations ?? []);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Gagal memuat kelompok lokasi."
        );
      } finally {
        setLoadingLocations(false);
      }
    },
    [sessionToken]
  );

  useEffect(() => {
    if (step === 3) {
      void fetchDateQuotas();
    } else if (step === 4 && selectedDate) {
      void fetchLocations(selectedDate);
    }
  }, [step, selectedDate, fetchDateQuotas, fetchLocations]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([, val]) => val.quantity > 0)
      .map(([menuItemId, val]) => {
        const item = menuItems.find((m) => m.id === menuItemId);
        if (!item) return null;
        return { ...item, quantity: val.quantity, notes: val.notes };
      })
      .filter(Boolean) as (MenuItem & { quantity: number; notes: string })[];
  }, [cart, menuItems]);

  const subtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cartItems]
  );

  const recommendedDp = useMemo(() => {
    if (subtotal <= 0) return 100000;
    return Math.ceil((subtotal * settings.minDpPercent) / 100 / 1000) * 1000;
  }, [subtotal, settings.minDpPercent]);

  const filteredMenu = useMemo(
    () => menuItems.filter((m) => m.category === menuTab),
    [menuItems, menuTab]
  );

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === selectedLocationId) ?? null,
    [locations, selectedLocationId]
  );

  const countdownFormatted = useMemo(() => {
    const m = Math.floor(remainingSeconds / 60);
    const s = remainingSeconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }, [remainingSeconds]);

  if (!operational.isOpen && !submittedReservation) {
    return (
      <ClosedScreen
        restaurantName={settings.restaurantName}
        tagline={settings.tagline}
        operational={operational}
      />
    );
  }

  if (submittedReservation) {
    return (
      <ReceiptView
        reservation={submittedReservation}
        restaurantName={settings.restaurantName}
        address={settings.address}
        adminWhatsapp={settings.adminWhatsapp}
        onResetToHome={() => {
          setSubmittedReservation(null);
          setStep(1);
          setCart({});
          setSelectedDate("");
          setSelectedLocationId("");
          setDpAmountInput("");
          setProofUrl("");
          setProofPreview("");
          setCustomerNote("");
          window.history.replaceState(null, "", "/");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    );
  }

  const updateCartQty = (menuItemId: string, delta: number) => {
    setCart((prev) => {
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

  const updateCartNote = (menuItemId: string, notes: string) => {
    setCart((prev) => {
      const current = prev[menuItemId];
      if (!current) return prev;
      return { ...prev, [menuItemId]: { ...current, notes } };
    });
  };

  const handleReleaseAndChangeSeats = async () => {
    if (sessionToken) {
      await fetch(`/api/locks?sessionToken=${encodeURIComponent(sessionToken)}`, {
        method: "DELETE",
      }).catch(() => undefined);
    }
    setActiveLock(null);
    setStep(4);
  };

  const handleStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (customerName.trim().length < 2) {
      setErrorMsg("Mohon isi nama lengkap Anda (minimal 2 huruf).");
      return;
    }
    const digits = customerPhone.replace(/\D/g, "");
    if (digits.length < 8) {
      setErrorMsg("Mohon isi nomor HP / WhatsApp yang valid.");
      return;
    }
    if (!senderName) setSenderName(customerName.trim());
    setStep(3);
  };

  const handleLockAndProceed = async () => {
    if (!selectedLocation) {
      setErrorMsg("Pilih kelompok lokasi terlebih dahulu.");
      return;
    }
    if (seatCount < 1 || seatCount > selectedLocation.availableSeats) {
      setErrorMsg(
        `Jumlah kursi tidak valid. Tersedia ${selectedLocation.availableSeats} kursi.`
      );
      return;
    }

    setLocking(true);
    setErrorMsg(null);
    try {
      const tok = resolveSessionToken();

      const res = await fetch("/api/locks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionToken: tok,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          reservationDate: selectedDate,
          locationId: selectedLocation.id,
          seatCount,
        }),
      });
      const { data } = await parseJsonSafe<{
        lock?: SeatLock;
        location?: { name: string };
        error?: string;
      }>(res);
      if (!res.ok || !data?.lock) {
        throw new Error(data?.error || "Gagal mengunci kursi.");
      }

      setActiveLock({
        ...data.lock,
        locationName: data.location?.name ?? selectedLocation.name,
      });
      setStep(5);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengunci kursi.");
      void fetchLocations(selectedDate);
    } finally {
      setLocking(false);
    }
  };

  const handleGoToPayment = () => {
    setErrorMsg(null);
    if (!dpAmountInput) {
      setDpAmountInput(String(recommendedDp));
    }
    if (!selectedBank && bankAccounts[0]) {
      setSelectedBank(
        `${bankAccounts[0].bankName} - ${bankAccounts[0].accountNumber}`
      );
    }
    setStep(6);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCopyAccount = async (bank: BankAccount) => {
    try {
      await navigator.clipboard.writeText(bank.accountNumber);
      setCopiedBankId(bank.id);
      setTimeout(() => setCopiedBankId(null), 2000);
    } catch {
      // Fallback noop
    }
  };

  const handleProofFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setErrorMsg(null);
    setUploadingProof(true);
    try {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
      const localUrl = URL.createObjectURL(file);
      previewObjectUrlRef.current = localUrl;
      setProofPreview(localUrl);
      const uploadedUrl = await uploadImageToServer(file, "proofs");
      setProofUrl(uploadedUrl);
    } catch (err) {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
        previewObjectUrlRef.current = "";
      }
      setProofPreview("");
      setProofUrl("");
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengunggah bukti transfer."
      );
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitReservation = async () => {
    setErrorMsg(null);
    if (!activeLock) {
      setErrorMsg("Waktu penguncian kursi habis. Silakan pilih kursi ulang.");
      setStep(4);
      return;
    }

    const dpAmount = Number(dpAmountInput.replace(/\D/g, ""));
    if (!Number.isFinite(dpAmount) || dpAmount <= 0) {
      setErrorMsg("Mohon masukkan jumlah DP yang ditransfer.");
      return;
    }
    if (bankAccounts.length === 0) {
      setErrorMsg(
        "Nomor rekening tujuan belum diatur oleh restoran. Silakan hubungi admin."
      );
      return;
    }
    if (!selectedBank) {
      setErrorMsg("Pilih bank tujuan transfer.");
      return;
    }
    if (!proofUrl) {
      setErrorMsg("Mohon unggah gambar tangkapan layar bukti transfer.");
      return;
    }

    setSubmitting(true);
    try {
      const tok = resolveSessionToken();
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionToken: tok,
          items: cartItems.map((i) => ({
            menuItemId: i.id,
            quantity: i.quantity,
            notes: i.notes,
          })),
          dpAmount,
          bankTarget: selectedBank,
          senderName: senderName.trim(),
          paymentProofUrl: proofUrl,
          customerNote: customerNote.trim(),
        }),
      });

      const { data } = await parseJsonSafe<{
        reservation?: Reservation;
        error?: string;
      }>(res);
      if (!res.ok || !data?.reservation) {
        if (res.status === 413) {
          throw new Error(
            "Ukuran bukti transfer terlalu besar. Coba unggah ulang screenshot yang lebih ringan."
          );
        }
        throw new Error(
          data?.error || `Gagal menyimpan reservasi (HTTP ${res.status}).`
        );
      }

      setActiveLock(null);
      setSubmittedReservation(data.reservation);
      window.history.replaceState(
        null,
        "",
        `/bukti/${encodeURIComponent(data.reservation.code)}`
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengirim reservasi."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupCode.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/bukti/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-dvh bg-[#faf8f4] flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#e6dfd3]">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  if (step === 5) {
                    void handleReleaseAndChangeSeats();
                  } else {
                    setStep((prev) => (prev - 1) as Step);
                  }
                }}
                className="h-9 w-9 rounded-full bg-[#f4f1eb] flex items-center justify-center text-[#1a2420] shrink-0 active:scale-95"
                aria-label="Kembali"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : null}
            <div className="min-w-0">
              <p className="font-serif text-lg font-bold text-[#0f4c3a] leading-none truncate">
                {settings.restaurantName}
              </p>
              <p className="text-[11px] text-[#5c6b64] mt-0.5 truncate">
                {step === 1
                  ? `Buka ${String(settings.openHourWib).padStart(2, "0")}:00 – ${String(settings.closeHourWib).padStart(2, "0")}:00 WIB`
                  : `Langkah ${step - 1} dari 5 · ${STEP_LABELS[step]}`}
              </p>
            </div>
          </div>

          {promoAssets.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowPromoModal("all")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f8f1e4] border border-[#e7d6b8] px-3 py-1.5 text-xs font-semibold text-[#8a5e1e] shrink-0 active:scale-95"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Buku Menu</span>
            </button>
          ) : null}
        </div>

        {/* Step Progress Bar (Steps 2..6) */}
        {step >= 2 ? (
          <div className="max-w-2xl mx-auto px-4 pb-2.5">
            <div className="grid grid-cols-5 gap-1.5">
              {([2, 3, 4, 5, 6] as Step[]).map((s) => (
                <div
                  key={s}
                  className={`h-1.5 rounded-full transition-all ${
                    s <= step ? "bg-[#0f4c3a]" : "bg-[#e6dfd3]"
                  }`}
                />
              ))}
            </div>
          </div>
        ) : null}

        {/* Pinned 10-minute Lock Banner during Steps 5 & 6 */}
        {activeLock && step >= 5 ? (
          <div className="bg-[#0f4c3a] text-white">
            <div className="max-w-2xl mx-auto px-4 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="h-3.5 w-3.5 text-[#f3cf92] shrink-0" />
                <span className="truncate">
                  <strong>{activeLock.locationName}</strong> ({activeLock.seatCount} kursi) dikunci
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono font-bold ${
                    remainingSeconds < 120
                      ? "bg-rose-500 text-white animate-pulse"
                      : "bg-white/15 text-[#f3cf92]"
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  {countdownFormatted}
                </span>
                <button
                  type="button"
                  onClick={handleReleaseAndChangeSeats}
                  className="underline text-[#d9e6e0] text-[11px]"
                >
                  Ubah
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 pb-32">
        {errorMsg ? (
          <div className="mb-4 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        {/* ==================== STEP 1: WELCOME ==================== */}
        {step === 1 ? (
          <div className="space-y-6">
            <section className="rounded-3xl overflow-hidden bg-white border border-[#e6dfd3] shadow-sm">
              <div className="relative h-60 sm:h-72 bg-[#0f4c3a]">
                <img
                  src="/images/indoor-hall.jpg"
                  alt={settings.restaurantName}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#09291f]/90 via-[#09291f]/35 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 text-white">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-sm px-3 py-1 text-[11px] font-semibold mb-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    Reservasi Dibuka · {operational.currentTimeWib} WIB
                  </div>
                  <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-tight">
                    {settings.restaurantName}
                  </h1>
                  <p className="text-sm text-[#e1ece7] mt-1">
                    {settings.tagline}
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs text-[#5c6b64] flex items-start gap-2">
                  <MapPin className="h-4 w-4 text-[#0f4c3a] shrink-0 mt-0.5" />
                  <span>{settings.address}</span>
                </p>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-2xl bg-[#f4f7f5] p-3">
                    <p className="text-base font-bold text-[#0f4c3a]">
                      {initialData.locationsCount}
                    </p>
                    <p className="text-[11px] text-[#5c6b64]">Area Pilihan</p>
                  </div>
                  <div className="rounded-2xl bg-[#f4f7f5] p-3">
                    <p className="text-base font-bold text-[#0f4c3a]">
                      {initialData.totalSeats}
                    </p>
                    <p className="text-[11px] text-[#5c6b64]">Total Kursi</p>
                  </div>
                  <div className="rounded-2xl bg-[#fbf6ee] p-3">
                    <p className="text-base font-bold text-[#8a5e1e]">
                      {settings.lockMinutes} mnt
                    </p>
                    <p className="text-[11px] text-[#7a6342]">Lock Kursi</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="w-full h-13 rounded-2xl bg-[#0f4c3a] hover:bg-[#0a3629] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition"
                >
                  Pesan Meja Sekarang
                  <ArrowRight className="h-4 w-4" />
                </button>
                <p className="text-center text-[11px] text-[#7a8680]">
                  Tanpa perlu buat akun atau login · Konfirmasi via transfer bank & WhatsApp
                </p>
              </div>
            </section>

            {/* Promo Diskon & Buku Menu Gallery */}
            {promoAssets.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#1a2420] flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[#c48f45]" />
                    Promo & Buku Menu
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowPromoModal("all")}
                    className="text-xs font-semibold text-[#0f4c3a]"
                  >
                    Lihat semua
                  </button>
                </div>

                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                  {promoAssets.map((asset) => {
                    const pdf = isPdfAsset(asset);
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => setShowPromoModal(asset.kind)}
                        className="w-64 shrink-0 text-left bg-white border border-[#e6dfd3] rounded-2xl overflow-hidden shadow-xs active:scale-[0.99] transition"
                      >
                        {pdf ? (
                          <div className="w-full h-36 bg-[#0f4c3a] text-white flex flex-col items-center justify-center gap-2">
                            <FileText className="h-10 w-10 text-[#f3cf92]" />
                            <span className="rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold">
                              Buka Dokumen PDF
                            </span>
                          </div>
                        ) : (
                          <img
                            src={asset.imageUrl}
                            alt={asset.title}
                            className="w-full h-36 object-cover bg-[#efe9de]"
                          />
                        )}
                        <div className="p-3">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#8a5e1e]">
                            {asset.kind === "discount_poster" ? (
                              <>
                                <Tag className="h-3 w-3" /> Poster Diskon
                              </>
                            ) : (
                              <>
                                <BookOpen className="h-3 w-3" /> Buku Menu{" "}
                                {pdf ? "(PDF)" : ""}
                              </>
                            )}
                          </span>
                          <p className="text-xs font-semibold text-[#1a2420] mt-1 line-clamp-2">
                            {asset.title}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* Cek Status Reservasi */}
            <section className="bg-white border border-[#e6dfd3] rounded-2xl p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#1a2420]">
                Sudah memesan? Cek status / unduh ulang bukti pemesanan
              </p>
              <form onSubmit={handleLookupSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-[#8d9993] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value)}
                    placeholder="Masukkan kode EMR-..."
                    className="w-full h-11 pl-9 pr-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm uppercase focus:outline-none focus:border-[#0f4c3a]"
                  />
                </div>
                <button
                  type="submit"
                  className="h-11 px-4 rounded-xl bg-[#1a2420] text-white text-sm font-semibold active:scale-[0.98]"
                >
                  Cek
                </button>
              </form>
            </section>
          </div>
        ) : null}

        {/* ==================== STEP 2: DATA DIRI ==================== */}
        {step === 2 ? (
          <form onSubmit={handleStep2Next} className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl font-bold text-[#1a2420]">
                Data Diri Pemesan
              </h2>
              <p className="text-sm text-[#5c6b64] mt-1">
                Isi nama dan nomor WhatsApp aktif untuk konfirmasi & pengingat reservasi.
              </p>
            </div>

            <div className="bg-white border border-[#e6dfd3] rounded-3xl p-5 space-y-4 shadow-xs">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1a2420]">
                  Nama Lengkap <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  autoComplete="name"
                  className="w-full h-12 px-4 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm focus:outline-none focus:border-[#0f4c3a] focus:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1a2420]">
                  Nomor HP / WhatsApp <span className="text-rose-600">*</span>
                </label>
                <input
                  type="tel"
                  required
                  inputMode="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  autoComplete="tel"
                  className="w-full h-12 px-4 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm focus:outline-none focus:border-[#0f4c3a] focus:bg-white"
                />
                <p className="text-[11px] text-[#7a8680]">
                  Admin akan mengirimkan pengingat jadwal reservasi ke nomor ini.
                </p>
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-13 rounded-2xl bg-[#0f4c3a] hover:bg-[#0a3629] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99]"
            >
              Lanjut Pilih Tanggal
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : null}

        {/* ==================== STEP 3: PILIH TANGGAL ==================== */}
        {step === 3 ? (
          <div className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl font-bold text-[#1a2420]">
                Pilih Tanggal Reservasi
              </h2>
              <p className="text-sm text-[#5c6b64] mt-1">
                Kuota kursi diperbarui secara langsung untuk 14 hari ke depan.
              </p>
            </div>

            {loadingDates ? (
              <div className="py-12 flex flex-col items-center gap-2 text-[#5c6b64]">
                <Loader2 className="h-6 w-6 animate-spin text-[#0f4c3a]" />
                <span className="text-xs">Memuat sisa kuota tanggal...</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {dateQuotas.map((q) => {
                  const { weekday, day, month } = formatTanggalPendek(q.date);
                  const isFull = q.availableSeats === 0;
                  const isLow = q.availableSeats > 0 && q.availableSeats <= 8;
                  const selected = selectedDate === q.date;

                  return (
                    <button
                      key={q.date}
                      type="button"
                      disabled={isFull}
                      onClick={() => {
                        setSelectedDate(q.date);
                        setSelectedLocationId("");
                        setStep(4);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className={`text-left rounded-2xl border p-3.5 transition active:scale-[0.98] ${
                        isFull
                          ? "bg-[#f1ede6] border-[#e6dfd3] opacity-60 cursor-not-allowed"
                          : selected
                            ? "bg-[#0f4c3a] border-[#0f4c3a] text-white shadow-sm"
                            : "bg-white border-[#e6dfd3] hover:border-[#0f4c3a]"
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <p
                            className={`text-[11px] font-semibold uppercase ${
                              selected ? "text-[#d9e6e0]" : "text-[#5c6b64]"
                            }`}
                          >
                            {q.date === todayWib ? "Hari Ini" : weekday}
                          </p>
                          <p className="text-xl font-bold mt-0.5 leading-none">
                            {day}{" "}
                            <span className="text-xs font-medium">{month}</span>
                          </p>
                        </div>
                        <Calendar
                          className={`h-4 w-4 ${
                            selected ? "text-[#f3cf92]" : "text-[#8d9993]"
                          }`}
                        />
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-black/8 flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isFull
                              ? "bg-rose-100 text-rose-700"
                              : isLow
                                ? "bg-amber-100 text-amber-800"
                                : selected
                                  ? "bg-white/20 text-white"
                                  : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {isFull ? "Penuh" : `Sisa ${q.availableSeats} kursi`}
                        </span>
                      </div>
                      {q.lockedSeats > 0 && !isFull ? (
                        <p className="text-[10px] text-[#7a8680] mt-1">
                          {q.lockedSeats} sedang dikunci
                        </p>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* ==================== STEP 4: KELOMPOK LOKASI & KURSI ==================== */}
        {step === 4 ? (
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold text-[#0f4c3a] mb-0.5">
                {formatTanggalId(selectedDate)}
              </p>
              <h2 className="font-serif text-2xl font-bold text-[#1a2420]">
                Pilih Area & Jumlah Kursi
              </h2>
              <p className="text-sm text-[#5c6b64] mt-1">
                Setelah memilih kursi, sistem otomatis mengunci kursi Anda selama{" "}
                <strong>{settings.lockMinutes} menit</strong> agar tidak diambil pelanggan lain.
              </p>
            </div>

            {loadingLocations ? (
              <div className="py-12 flex flex-col items-center gap-2 text-[#5c6b64]">
                <Loader2 className="h-6 w-6 animate-spin text-[#0f4c3a]" />
                <span className="text-xs">Memuat sisa kursi tiap area...</span>
              </div>
            ) : (
              <div className="space-y-3.5">
                {locations.map((loc) => {
                  const full = loc.availableSeats === 0;
                  const active = selectedLocationId === loc.id;
                  return (
                    <div
                      key={loc.id}
                      onClick={() => {
                        if (full) return;
                        setSelectedLocationId(loc.id);
                        setSeatCount((prev) =>
                          Math.min(Math.max(1, prev), loc.availableSeats)
                        );
                      }}
                      className={`bg-white rounded-3xl overflow-hidden border-2 transition cursor-pointer ${
                        full
                          ? "opacity-60 border-[#e6dfd3] cursor-not-allowed"
                          : active
                            ? "border-[#0f4c3a] shadow-md"
                            : "border-[#e6dfd3] hover:border-[#b7c7c0]"
                      }`}
                    >
                      <div className="relative h-40 bg-[#e8e2d6]">
                        {loc.photoUrl ? (
                          <img
                            src={loc.photoUrl}
                            alt={loc.name}
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                        <div className="absolute top-3 right-3">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold shadow-xs ${
                              full
                                ? "bg-rose-600 text-white"
                                : loc.availableSeats <= 6
                                  ? "bg-amber-500 text-white"
                                  : "bg-[#0f4c3a] text-white"
                            }`}
                          >
                            {full
                              ? "Penuh"
                              : `Sisa ${loc.availableSeats} / ${loc.totalSeats} kursi`}
                          </span>
                        </div>
                        {active ? (
                          <div className="absolute top-3 left-3 h-7 w-7 rounded-full bg-[#0f4c3a] text-white flex items-center justify-center shadow-xs">
                            <Check className="h-4 w-4" />
                          </div>
                        ) : null}
                      </div>

                      <div className="p-4">
                        <h3 className="font-bold text-base text-[#1a2420]">
                          {loc.name}
                        </h3>
                        <p className="text-xs text-[#5c6b64] mt-1 leading-relaxed">
                          {loc.description}
                        </p>
                        {loc.lockedSeats > 0 ? (
                          <p className="text-[11px] text-amber-700 mt-2 inline-flex items-center gap-1 font-medium">
                            <Lock className="h-3 w-3" />
                            {loc.lockedSeats} kursi sedang dikunci pelanggan lain
                          </p>
                        ) : null}

                        {active && !full ? (
                          <div
                            className="mt-4 pt-3.5 border-t border-[#e6dfd3] flex items-center justify-between gap-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div>
                              <p className="text-xs font-semibold text-[#1a2420] flex items-center gap-1.5">
                                <Users className="h-3.5 w-3.5 text-[#0f4c3a]" />
                                Jumlah Kursi
                              </p>
                              <p className="text-[11px] text-[#5c6b64]">
                                Maks. {loc.availableSeats} kursi tersedia
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setSeatCount((c) => Math.max(1, c - 1))
                                }
                                className="h-10 w-10 rounded-xl bg-[#f4f1eb] flex items-center justify-center text-[#1a2420] active:scale-95"
                              >
                                <Minus className="h-4 w-4" />
                              </button>
                              <span className="w-8 text-center text-lg font-bold text-[#0f4c3a]">
                                {seatCount}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSeatCount((c) =>
                                    Math.min(loc.availableSeats, c + 1)
                                  )
                                }
                                className="h-10 w-10 rounded-xl bg-[#0f4c3a] flex items-center justify-center text-white active:scale-95"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* ==================== STEP 5: PILIH MENU ==================== */}
        {step === 5 ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#1a2420]">
                  Pilih Menu Pre-Order
                </h2>
                <p className="text-xs text-[#5c6b64] mt-1">
                  Pesanan Anda dipisahkan antara makanan & minuman agar dapur lebih cepat menyiapkan.
                </p>
              </div>
            </div>

            {promoAssets.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowPromoModal("all")}
                className="w-full rounded-2xl bg-[#fbf6ee] border border-[#e7d6b8] px-4 py-3 flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Tag className="h-4 w-4 text-[#8a5e1e]" />
                  <div>
                    <p className="text-xs font-bold text-[#8a5e1e]">
                      Lihat Buku Menu & Poster Diskon Khusus
                    </p>
                    <p className="text-[11px] text-[#7a6342]">
                      {promoAssets.length} gambar tersedia
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#8a5e1e]" />
              </button>
            ) : null}

            {/* Tabs Makanan / Minuman */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#ece6db]">
              <button
                type="button"
                onClick={() => setMenuTab("makanan")}
                className={`h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                  menuTab === "makanan"
                    ? "bg-white text-[#0f4c3a] shadow-xs"
                    : "text-[#5c6b64]"
                }`}
              >
                <Utensils className="h-4 w-4" />
                Makanan
              </button>
              <button
                type="button"
                onClick={() => setMenuTab("minuman")}
                className={`h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                  menuTab === "minuman"
                    ? "bg-white text-[#0f4c3a] shadow-xs"
                    : "text-[#5c6b64]"
                }`}
              >
                <Coffee className="h-4 w-4" />
                Minuman
              </button>
            </div>

            <div className="space-y-3">
              {filteredMenu.map((item) => {
                const entry = cart[item.id];
                const qty = entry?.quantity ?? 0;

                return (
                  <div
                    key={item.id}
                    className={`bg-white border rounded-2xl p-4 transition ${
                      qty > 0 ? "border-[#0f4c3a]" : "border-[#e6dfd3]"
                    }`}
                  >
                    <div className="flex gap-3.5 items-start">
                      {item.photoUrl ? (
                        <img
                          src={item.photoUrl}
                          alt={item.name}
                          className="h-18 w-18 rounded-xl object-cover bg-[#efe9de] shrink-0"
                        />
                      ) : null}
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-bold text-[#1a2420]">
                          {item.name}
                        </h3>
                        {item.description ? (
                          <p className="text-xs text-[#5c6b64] mt-0.5 line-clamp-2">
                            {item.description}
                          </p>
                        ) : null}
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#0f4c3a]">
                            {formatRupiah(item.price)}
                          </span>

                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.id, 1)}
                              className="h-8 px-3.5 rounded-full bg-[#e8f1ed] text-[#0f4c3a] text-xs font-bold active:scale-95"
                            >
                              + Tambah
                            </button>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.id, -1)}
                                className="h-8 w-8 rounded-full bg-[#f4f1eb] flex items-center justify-center text-[#1a2420]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-6 text-center text-sm font-bold text-[#0f4c3a]">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.id, 1)}
                                className="h-8 w-8 rounded-full bg-[#0f4c3a] flex items-center justify-center text-white"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {qty > 0 ? (
                      <input
                        type="text"
                        value={entry?.notes ?? ""}
                        onChange={(e) => updateCartNote(item.id, e.target.value)}
                        placeholder="Catatan (mis. pedas sedang, tanpa es)..."
                        className="mt-3 w-full h-9 px-3 rounded-lg bg-[#faf8f4] border border-[#e6dfd3] text-xs focus:outline-none focus:border-[#0f4c3a]"
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* ==================== STEP 6: METODE PEMBAYARAN ==================== */}
        {step === 6 ? (
          <div className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl font-bold text-[#1a2420]">
                Metode Pembayaran (Transfer DP)
              </h2>
              <p className="text-sm text-[#5c6b64] mt-1">
                Silakan transfer DP ke salah satu rekening di bawah ini, lalu unggah bukti tangkapan layar transfer. Pembayaran akan divalidasi manual oleh admin.
              </p>
            </div>

            {/* Ringkasan Singkat */}
            <div className="rounded-2xl bg-[#f4f7f5] border border-[#dce6e0] p-4 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5c6b64]">Jadwal</span>
                <span className="font-semibold text-[#1a2420]">
                  {formatTanggalId(activeLock?.reservationDate ?? selectedDate)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5c6b64]">Area & Kursi</span>
                <span className="font-semibold text-[#1a2420]">
                  {activeLock?.locationName} · {activeLock?.seatCount} kursi
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5c6b64]">Total Estimasi Menu</span>
                <span className="font-semibold text-[#1a2420]">
                  {formatRupiah(subtotal)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#dce6e0]">
                <span className="font-bold text-[#0f4c3a]">
                  Saran Minimal DP ({settings.minDpPercent}%)
                </span>
                <span className="font-bold text-[#0f4c3a]">
                  {formatRupiah(recommendedDp)}
                </span>
              </div>
            </div>

            {/* Daftar Nomor Rekening */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5c6b64]">
                Pilih Nomor Rekening Tujuan
              </p>
              {bankAccounts.map((bank) => {
                const val = `${bank.bankName} - ${bank.accountNumber}`;
                const chosen = selectedBank === val;
                return (
                  <div
                    key={bank.id}
                    onClick={() => setSelectedBank(val)}
                    className={`rounded-2xl bg-white border-2 p-4 flex items-center justify-between gap-3 cursor-pointer transition ${
                      chosen ? "border-[#0f4c3a] shadow-xs" : "border-[#e6dfd3]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0f4c3a]">
                        Bank {bank.bankName}
                      </p>
                      <p className="text-lg font-mono font-bold text-[#1a2420] tracking-wide mt-0.5">
                        {bank.accountNumber}
                      </p>
                      <p className="text-xs text-[#5c6b64]">
                        a.n. {bank.accountHolder}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopyAccount(bank);
                      }}
                      className="h-9 px-3 rounded-xl bg-[#f4f1eb] hover:bg-[#e8e1d5] text-[#1a2420] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      {copiedBankId === bank.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Salin
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Form Jumlah DP & Upload Bukti TF */}
            <div className="bg-white border border-[#e6dfd3] rounded-3xl p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1a2420]">
                  Jumlah DP yang Ditransfer (Rp){" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={dpAmountInput}
                  onChange={(e) => setDpAmountInput(e.target.value)}
                  placeholder={String(recommendedDp)}
                  className="w-full h-12 px-4 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-base font-semibold focus:outline-none focus:border-[#0f4c3a] focus:bg-white"
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDpAmountInput(String(recommendedDp))}
                    className="rounded-full bg-[#e8f1ed] px-3 py-1 text-[11px] font-semibold text-[#0f4c3a]"
                  >
                    DP {settings.minDpPercent}% ({formatRupiah(recommendedDp)})
                  </button>
                  {subtotal > recommendedDp ? (
                    <button
                      type="button"
                      onClick={() => setDpAmountInput(String(subtotal))}
                      className="rounded-full bg-[#f4f1eb] px-3 py-1 text-[11px] font-semibold text-[#5c6b64]"
                    >
                      Bayar Penuh ({formatRupiah(subtotal)})
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1a2420]">
                  Nama Pemilik Rekening Pengirim
                </label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Nama sesuai di bukti transfer"
                  className="w-full h-11 px-4 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm focus:outline-none focus:border-[#0f4c3a] focus:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1a2420]">
                  Upload Bukti Transfer (Screenshot){" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleProofFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingProof}
                  className="w-full rounded-2xl border-2 border-dashed border-[#c8bfae] bg-[#faf8f4] hover:border-[#0f4c3a] p-4 flex flex-col items-center justify-center gap-2 transition"
                >
                  {uploadingProof ? (
                    <>
                      <Loader2 className="h-7 w-7 animate-spin text-[#0f4c3a]" />
                      <span className="text-xs font-medium text-[#5c6b64]">
                        Mengompresi & mengunggah bukti transfer...
                      </span>
                    </>
                  ) : proofPreview ? (
                    <div className="w-full space-y-2">
                      <img
                        src={proofPreview}
                        alt="Preview bukti transfer"
                        className="w-full max-h-60 object-contain rounded-xl bg-white border border-[#e6dfd3]"
                      />
                      <p className="text-xs font-semibold text-[#0f4c3a]">
                        ✓ Bukti transfer siap — ketuk untuk mengganti
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="h-12 w-12 rounded-2xl bg-[#e8f1ed] text-[#0f4c3a] flex items-center justify-center">
                        <ImagePlus className="h-6 w-6" />
                      </div>
                      <span className="text-sm font-semibold text-[#1a2420]">
                        Pilih Gambar / Screenshot Bukti TF
                      </span>
                      <span className="text-[11px] text-[#7a8680]">
                        JPG, PNG, WebP · Otomatis dikompres agar ringan
                      </span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1a2420]">
                  Catatan Tambahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Contoh: Minta meja dekat jendela / kursi bayi..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm focus:outline-none focus:border-[#0f4c3a] focus:bg-white resize-none"
                />
              </div>
            </div>
          </div>
        ) : null}

        <SiteFooter restaurantName={settings.restaurantName} />
      </main>

      {/* ==================== STICKY BOTTOM CTA BAR ==================== */}
      {step === 4 ? (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#e6dfd3] pb-safe">
          <div className="max-w-2xl mx-auto px-4 pt-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1a2420] truncate">
                {selectedLocation
                  ? `${selectedLocation.name} · ${seatCount} kursi`
                  : "Pilih area & kursi"}
              </p>
              <p className="text-[11px] text-[#5c6b64]">
                Otomatis dikunci {settings.lockMinutes} menit
              </p>
            </div>
            <button
              type="button"
              disabled={!selectedLocation || locking}
              onClick={handleLockAndProceed}
              className="h-12 px-5 rounded-2xl bg-[#0f4c3a] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 active:scale-[0.98]"
            >
              {locking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              Kunci & Pilih Menu
            </button>
          </div>
        </div>
      ) : null}

      {step === 5 ? (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#e6dfd3] pb-safe">
          <div className="max-w-2xl mx-auto px-4 pt-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-[#5c6b64]">
                {cartItems.reduce((s, i) => s + i.quantity, 0)} item dipilih
              </p>
              <p className="text-base font-bold text-[#0f4c3a]">
                {formatRupiah(subtotal)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleGoToPayment}
              className="h-12 px-5 rounded-2xl bg-[#0f4c3a] text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 active:scale-[0.98]"
            >
              {cartItems.length > 0 ? "Lanjut Pembayaran" : "Lewati & Bayar DP"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {step === 6 ? (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#e6dfd3] pb-safe">
          <div className="max-w-2xl mx-auto px-4 pt-3">
            <button
              type="button"
              disabled={submitting || uploadingProof}
              onClick={handleSubmitReservation}
              className="w-full h-13 rounded-2xl bg-[#0f4c3a] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm active:scale-[0.99]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan Reservasi...
                </>
              ) : (
                <>
                  Konfirmasi & Lihat Bukti Pemesanan
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}

      {showPromoModal ? (
        <PromoGalleryModal
          assets={promoAssets}
          initialTab={showPromoModal}
          onClose={() => setShowPromoModal(null)}
        />
      ) : null}
    </div>
  );
}
