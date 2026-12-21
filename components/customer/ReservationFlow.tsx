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
  History,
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
import { saveReservationToHistory } from "@/lib/customer-history";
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
import CustomerHistorySection from "./CustomerHistorySection";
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

  // Step 1 lookup code & saved history count
  const [lookupCode, setLookupCode] = useState("");
  const [historyCount, setHistoryCount] = useState(0);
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

      saveReservationToHistory(data.reservation);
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
    <div className="min-h-dvh bg-ambient-canvas flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 glass-bar border-b border-[#e4ddd0]/80 shadow-[0_4px_20px_-14px_rgba(11,63,48,0.18)]">
        <div className="max-w-2xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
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
                className="h-9 w-9 rounded-full bg-[#f1ede5] hover:bg-[#e5dfd3] flex items-center justify-center text-[#17211d] shrink-0 transition active:scale-95"
                aria-label="Kembali"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : null}
            <div className="min-w-0">
              <p className="font-serif text-[19px] font-bold text-[#0e4a38] leading-none truncate tracking-tight">
                {settings.restaurantName}
              </p>
              <p className="text-[11px] text-[#586760] mt-0.5 truncate">
                {step === 1
                  ? `Buka ${String(settings.openHourWib).padStart(2, "0")}:00 – ${String(settings.closeHourWib).padStart(2, "0")}:00 WIB`
                  : `Langkah ${step - 1} dari 5 · ${STEP_LABELS[step]}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {step === 1 && historyCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  document
                    .getElementById("riwayat-reservasi")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf3ee] hover:bg-[#dcebe3] border border-[#cde0d5] px-3 py-1.5 text-xs font-semibold text-[#0e4a38] shrink-0 shadow-xs transition active:scale-95"
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Riwayat</span>
                <span className="h-4.5 min-w-4.5 px-1 rounded-full bg-[#0e4a38] text-[#f3cf92] text-[10px] font-bold flex items-center justify-center">
                  {historyCount}
                </span>
              </button>
            ) : null}

            {promoAssets.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowPromoModal("all")}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#fbf3e3] to-[#f5e7ca] hover:brightness-[0.98] border border-[#e7d2a8] px-3.5 py-1.5 text-xs font-semibold text-[#865919] shrink-0 shadow-xs transition active:scale-95"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Buku Menu</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Labeled Step Progress Bar (Steps 2..6) */}
        {step >= 2 ? (
          <div className="max-w-2xl mx-auto px-4 pb-3 pt-0.5">
            <div className="flex items-center justify-between gap-1">
              {([2, 3, 4, 5, 6] as Step[]).map((s, idx) => {
                const done = s < step;
                const current = s === step;
                return (
                  <div key={s} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                    <div className="w-full flex items-center gap-1">
                      <span
                        className={`h-5 w-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 transition-all ${
                          done
                            ? "bg-[#0e4a38] text-[#f3cf92]"
                            : current
                              ? "bg-[#0e4a38] text-white ring-4 ring-[#0e4a38]/15"
                              : "bg-[#ebe5da] text-[#7c8882]"
                        }`}
                      >
                        {done ? <Check className="h-3 w-3" /> : idx + 1}
                      </span>
                      <div
                        className={`h-1 flex-1 rounded-full transition-all ${
                          s < step ? "bg-[#0e4a38]" : "bg-[#e7e0d4]"
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] truncate max-w-full leading-none ${
                        current
                          ? "font-bold text-[#0e4a38]"
                          : done
                            ? "font-semibold text-[#475650]"
                            : "text-[#8a948e]"
                      }`}
                    >
                      {STEP_LABELS[s]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Pinned 10-minute Lock Banner during Steps 5 & 6 */}
        {activeLock && step >= 5 ? (
          <div className="bg-emerald-mesh text-white border-t border-white/10">
            <div className="max-w-2xl mx-auto px-4 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="h-3.5 w-3.5 text-[#f3cf92] shrink-0" />
                <span className="truncate">
                  <strong>{activeLock.locationName}</strong> ({activeLock.seatCount} kursi) dikunci
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono font-bold shadow-xs ${
                    remainingSeconds < 120
                      ? "bg-rose-500 text-white animate-pulse"
                      : "bg-white/15 text-[#f3cf92] border border-white/15"
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  {countdownFormatted}
                </span>
                <button
                  type="button"
                  onClick={handleReleaseAndChangeSeats}
                  className="underline text-[#d9e6e0] hover:text-white text-[11px] font-medium"
                >
                  Ubah
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 sm:py-6 pb-32">
        {errorMsg ? (
          <div className="mb-4 rounded-2xl bg-rose-50/95 border border-rose-200 px-4 py-3 text-sm text-rose-800 shadow-xs animate-scale-in">
            {errorMsg}
          </div>
        ) : null}

        {/* ==================== STEP 1: WELCOME ==================== */}
        {step === 1 ? (
          <div key="step-1" className="space-y-6 animate-fade-up">
            <section className="rounded-[28px] overflow-hidden surface-card">
              <div className="relative h-64 sm:h-80 bg-[#0b3f30]">
                <img
                  src="/images/indoor-hall.jpg"
                  alt={settings.restaurantName}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06241b]/95 via-[#072c21]/40 to-[#06241b]/15" />
                <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#06241b]/55 border border-white/20 backdrop-blur-md px-3 py-1 text-[11px] font-semibold text-white">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    Buka · {operational.currentTimeWib} WIB
                  </div>
                  <div className="inline-flex items-center gap-1 rounded-full bg-[#f3cf92]/25 border border-[#f3cf92]/40 backdrop-blur-md px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#fae1b1]">
                    <Sparkles className="h-3 w-3" />
                    Tanpa Antre
                  </div>
                </div>
                <div className="absolute bottom-0 inset-x-0 p-5 sm:p-7 text-white">
                  <h1 className="font-serif text-[32px] sm:text-[42px] font-bold leading-[1.08] tracking-tight">
                    {settings.restaurantName}
                  </h1>
                  <p className="text-sm text-[#e1ece7] mt-1.5 max-w-md leading-relaxed">
                    {settings.tagline}
                  </p>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                <p className="text-xs text-[#586760] flex items-start gap-2.5 bg-[#f7f4ee] rounded-2xl px-3.5 py-2.5 border border-[#ece5d9]">
                  <MapPin className="h-4 w-4 text-[#0e4a38] shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{settings.address}</span>
                </p>

                <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center">
                  <div className="rounded-2xl bg-gradient-to-b from-[#eef5f1] to-[#e6f0eb] border border-[#d6e5dd] p-3.5">
                    <MapPin className="h-4 w-4 text-[#0e4a38] mx-auto mb-1 opacity-80" />
                    <p className="text-lg font-bold text-[#0e4a38] leading-none">
                      {initialData.locationsCount}
                    </p>
                    <p className="text-[11px] text-[#4e6359] mt-1 font-medium">
                      Area Pilihan
                    </p>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-b from-[#eef5f1] to-[#e6f0eb] border border-[#d6e5dd] p-3.5">
                    <Users className="h-4 w-4 text-[#0e4a38] mx-auto mb-1 opacity-80" />
                    <p className="text-lg font-bold text-[#0e4a38] leading-none">
                      {initialData.totalSeats}
                    </p>
                    <p className="text-[11px] text-[#4e6359] mt-1 font-medium">
                      Total Kursi
                    </p>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-b from-[#fcf6ea] to-[#f6ebd5] border border-[#ebd9b8] p-3.5">
                    <Lock className="h-4 w-4 text-[#8b5d1c] mx-auto mb-1 opacity-80" />
                    <p className="text-lg font-bold text-[#8b5d1c] leading-none">
                      {settings.lockMinutes} mnt
                    </p>
                    <p className="text-[11px] text-[#7b613b] mt-1 font-medium">
                      Lock Kursi
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="btn-emerald w-full h-13 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2"
                >
                  Pesan Meja Sekarang
                  <ArrowRight className="h-4 w-4" />
                </button>
                <p className="text-center text-[11px] text-[#73827b]">
                  Tanpa buat akun / login · Konfirmasi mudah via transfer bank &amp; WhatsApp
                </p>
              </div>
            </section>

            {/* Promo Diskon & Buku Menu Gallery */}
            {promoAssets.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-serif text-lg font-bold text-[#17211d] flex items-center gap-2">
                    <span className="h-7 w-7 rounded-xl bg-[#faf1e1] border border-[#ecd9b4] flex items-center justify-center">
                      <Sparkles className="h-3.5 w-3.5 text-[#b5802e]" />
                    </span>
                    Promo &amp; Buku Menu
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowPromoModal("all")}
                    className="text-xs font-semibold text-[#0e4a38] hover:underline inline-flex items-center gap-1"
                  >
                    Lihat semua <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 -mx-1 px-1">
                  {promoAssets.map((asset) => {
                    const pdf = isPdfAsset(asset);
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => setShowPromoModal(asset.kind)}
                        className="w-64 shrink-0 text-left surface-card surface-card-hover rounded-3xl overflow-hidden active:scale-[0.99]"
                      >
                        {pdf ? (
                          <div className="w-full h-36 bg-emerald-mesh text-white flex flex-col items-center justify-center gap-2">
                            <FileText className="h-10 w-10 text-[#f3cf92]" />
                            <span className="rounded-full bg-white/15 border border-white/20 px-3 py-0.5 text-[11px] font-bold">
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
                        <div className="p-3.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#8b5d1c]">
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
                          <p className="text-xs font-semibold text-[#17211d] mt-1 line-clamp-2 leading-snug">
                            {asset.title}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* Riwayat Reservasi Saya (tersimpan otomatis di perangkat ini) */}
            <CustomerHistorySection onCountChange={setHistoryCount} />

            {/* Cek Status Reservasi */}
            <section className="surface-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#eef4f1] text-[#0e4a38] flex items-center justify-center shrink-0">
                  <Search className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#17211d]">
                    Sudah memesan sebelumnya?
                  </p>
                  <p className="text-[11px] text-[#586760]">
                    Cek status validasi atau unduh ulang bukti pemesanan
                  </p>
                </div>
              </div>
              <form onSubmit={handleLookupSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value)}
                  placeholder="Masukkan kode EMR-..."
                  className="input-modern flex-1 h-11 px-4 rounded-xl text-sm uppercase"
                />
                <button
                  type="submit"
                  className="h-11 px-5 rounded-xl bg-[#17211d] hover:bg-[#0e4a38] text-white text-sm font-semibold transition active:scale-[0.98] shrink-0"
                >
                  Cek
                </button>
              </form>
            </section>
          </div>
        ) : null}

        {/* ==================== STEP 2: DATA DIRI ==================== */}
        {step === 2 ? (
          <form
            key="step-2"
            onSubmit={handleStep2Next}
            className="space-y-5 animate-fade-up"
          >
            <div>
              <h2 className="font-serif text-[26px] font-bold text-[#17211d] tracking-tight">
                Data Diri Pemesan
              </h2>
              <p className="text-sm text-[#586760] mt-1">
                Isi nama dan nomor WhatsApp aktif untuk konfirmasi &amp; pengingat reservasi.
              </p>
            </div>

            <div className="surface-card rounded-[26px] p-5 sm:p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#17211d]">
                  Nama Lengkap <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  autoComplete="name"
                  className="input-modern w-full h-12 px-4 rounded-xl text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#17211d]">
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
                  className="input-modern w-full h-12 px-4 rounded-xl text-sm"
                />
                <p className="text-[11px] text-[#73827b]">
                  Admin akan mengirimkan pengingat jadwal reservasi ke nomor ini.
                </p>
              </div>
            </div>

            <button
              type="submit"
              className="btn-emerald w-full h-13 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2"
            >
              Lanjut Pilih Tanggal
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : null}

        {/* ==================== STEP 3: PILIH TANGGAL ==================== */}
        {step === 3 ? (
          <div key="step-3" className="space-y-5 animate-fade-up">
            <div>
              <h2 className="font-serif text-[26px] font-bold text-[#17211d] tracking-tight">
                Pilih Tanggal Reservasi
              </h2>
              <p className="text-sm text-[#586760] mt-1">
                Kuota kursi diperbarui secara langsung untuk 14 hari ke depan.
              </p>
            </div>

            {loadingDates ? (
              <div className="py-14 flex flex-col items-center gap-2.5 text-[#586760]">
                <Loader2 className="h-6 w-6 animate-spin text-[#0e4a38]" />
                <span className="text-xs font-medium">Memuat sisa kuota tanggal...</span>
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
                      className={`text-left rounded-2xl p-4 transition active:scale-[0.98] ${
                        isFull
                          ? "bg-[#ede8df] border border-[#e2dbd0] opacity-60 cursor-not-allowed"
                          : selected
                            ? "bg-emerald-mesh border border-[#0e4a38] text-white shadow-lg"
                            : "surface-card surface-card-hover hover:border-[#0e4a38]/50"
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <p
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              selected ? "text-[#f3cf92]" : "text-[#586760]"
                            }`}
                          >
                            {q.date === todayWib ? "Hari Ini" : weekday}
                          </p>
                          <p className="text-2xl font-bold mt-1 leading-none tracking-tight">
                            {day}{" "}
                            <span className="text-xs font-semibold opacity-80">
                              {month}
                            </span>
                          </p>
                        </div>
                        <Calendar
                          className={`h-4 w-4 ${
                            selected ? "text-[#f3cf92]" : "text-[#8e9993]"
                          }`}
                        />
                      </div>

                      <div className="mt-3.5 pt-2.5 border-t border-black/6 flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isFull
                              ? "bg-rose-100 text-rose-700"
                              : isLow
                                ? "bg-amber-100 text-amber-800"
                                : selected
                                  ? "bg-white/20 text-white"
                                  : "bg-[#eaf4ef] text-[#0e4a38]"
                          }`}
                        >
                          {isFull ? "Penuh" : `Sisa ${q.availableSeats} kursi`}
                        </span>
                      </div>
                      {q.lockedSeats > 0 && !isFull ? (
                        <p className="text-[10px] text-[#73827b] mt-1.5 inline-flex items-center gap-1">
                          <Lock className="h-2.5 w-2.5" />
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
          <div key="step-4" className="space-y-5 animate-fade-up">
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf3ee] px-3 py-1 text-[11px] font-bold text-[#0e4a38] mb-2">
                <Calendar className="h-3.5 w-3.5" />
                {formatTanggalId(selectedDate)}
              </p>
              <h2 className="font-serif text-[26px] font-bold text-[#17211d] tracking-tight">
                Pilih Area &amp; Jumlah Kursi
              </h2>
              <p className="text-sm text-[#586760] mt-1">
                Setelah memilih kursi, sistem otomatis mengunci kursi Anda selama{" "}
                <strong>{settings.lockMinutes} menit</strong> agar tidak diambil pelanggan lain.
              </p>
            </div>

            {loadingLocations ? (
              <div className="py-14 flex flex-col items-center gap-2.5 text-[#586760]">
                <Loader2 className="h-6 w-6 animate-spin text-[#0e4a38]" />
                <span className="text-xs font-medium">Memuat sisa kursi tiap area...</span>
              </div>
            ) : (
              <div className="space-y-4">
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
                      className={`bg-white rounded-[26px] overflow-hidden border-2 transition-all cursor-pointer ${
                        full
                          ? "opacity-60 border-[#e4ddd0] cursor-not-allowed"
                          : active
                            ? "border-[#0e4a38] shadow-[0_14px_30px_-14px_rgba(11,63,48,0.28)]"
                            : "border-transparent shadow-[0_6px_20px_-12px_rgba(11,63,48,0.12)] hover:border-[#0e4a38]/35 surface-card-hover"
                      }`}
                    >
                      <div className="relative h-44 bg-[#e8e2d6]">
                        {loc.photoUrl ? (
                          <img
                            src={loc.photoUrl}
                            alt={loc.name}
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none" />
                        <div className="absolute top-3 right-3">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold shadow-sm backdrop-blur-sm ${
                              full
                                ? "bg-rose-600/95 text-white"
                                : loc.availableSeats <= 6
                                  ? "bg-amber-500/95 text-white"
                                  : "bg-[#0b3f30]/90 text-white"
                            }`}
                          >
                            {full
                              ? "Penuh"
                              : `Sisa ${loc.availableSeats} / ${loc.totalSeats} kursi`}
                          </span>
                        </div>
                        {active ? (
                          <div className="absolute top-3 left-3 h-8 w-8 rounded-full bg-[#0e4a38] text-[#f3cf92] ring-2 ring-white flex items-center justify-center shadow-md">
                            <Check className="h-4 w-4" />
                          </div>
                        ) : null}
                      </div>

                      <div className="p-4 sm:p-5">
                        <h3 className="font-bold text-base text-[#17211d]">
                          {loc.name}
                        </h3>
                        <p className="text-xs text-[#586760] mt-1 leading-relaxed">
                          {loc.description}
                        </p>
                        {loc.lockedSeats > 0 ? (
                          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/70 rounded-full px-2.5 py-0.5 mt-2.5 inline-flex items-center gap-1 font-semibold">
                            <Lock className="h-3 w-3" />
                            {loc.lockedSeats} kursi sedang dikunci pelanggan lain
                          </p>
                        ) : null}

                        {active && !full ? (
                          <div
                            className="mt-4 pt-3.5 border-t border-[#ece6da] flex items-center justify-between gap-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div>
                              <p className="text-xs font-bold text-[#17211d] flex items-center gap-1.5">
                                <Users className="h-3.5 w-3.5 text-[#0e4a38]" />
                                Jumlah Kursi
                              </p>
                              <p className="text-[11px] text-[#586760]">
                                Maks. {loc.availableSeats} kursi tersedia
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setSeatCount((c) => Math.max(1, c - 1))
                                }
                                className="h-10 w-10 rounded-xl bg-[#f2ede4] hover:bg-[#e7e0d4] flex items-center justify-center text-[#17211d] transition active:scale-95"
                              >
                                <Minus className="h-4 w-4" />
                              </button>
                              <span className="w-8 text-center text-lg font-bold text-[#0e4a38]">
                                {seatCount}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSeatCount((c) =>
                                    Math.min(loc.availableSeats, c + 1)
                                  )
                                }
                                className="btn-emerald h-10 w-10 rounded-xl flex items-center justify-center"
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
          <div key="step-5" className="space-y-4 animate-fade-up">
            <div>
              <h2 className="font-serif text-[26px] font-bold text-[#17211d] tracking-tight">
                Pilih Menu Pre-Order
              </h2>
              <p className="text-xs text-[#586760] mt-1">
                Pesanan dipisahkan antara makanan &amp; minuman agar dapur lebih cepat menyiapkan.
              </p>
            </div>

            {promoAssets.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowPromoModal("all")}
                className="w-full rounded-2xl bg-gradient-to-r from-[#fcf5e7] to-[#f6e8cc] border border-[#e7d3aa] px-4 py-3 flex items-center justify-between text-left shadow-xs hover:brightness-[0.99] transition active:scale-[0.99]"
              >
                <div className="flex items-center gap-3">
                  <span className="h-9 w-9 rounded-xl bg-white/80 text-[#9c6b1f] flex items-center justify-center shrink-0">
                    <Tag className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#825617]">
                      Lihat Buku Menu &amp; Poster Diskon Khusus
                    </p>
                    <p className="text-[11px] text-[#7a613c]">
                      {promoAssets.length} lampiran tersedia (Gambar / PDF)
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#825617] shrink-0" />
              </button>
            ) : null}

            {/* Tabs Makanan / Minuman */}
            <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#eae4d9]">
              <button
                type="button"
                onClick={() => setMenuTab("makanan")}
                className={`h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                  menuTab === "makanan"
                    ? "bg-white text-[#0e4a38] shadow-sm"
                    : "text-[#586760] hover:text-[#17211d]"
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
                    ? "bg-white text-[#0e4a38] shadow-sm"
                    : "text-[#586760] hover:text-[#17211d]"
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
                    className={`rounded-2xl p-4 transition-all ${
                      qty > 0
                        ? "bg-white border-2 border-[#0e4a38] shadow-[0_10px_24px_-14px_rgba(11,63,48,0.28)]"
                        : "surface-card surface-card-hover"
                    }`}
                  >
                    <div className="flex gap-3.5 items-start">
                      {item.photoUrl ? (
                        <img
                          src={item.photoUrl}
                          alt={item.name}
                          className="h-18 w-18 rounded-2xl object-cover bg-[#efe9de] shrink-0"
                        />
                      ) : null}
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-bold text-[#17211d]">
                          {item.name}
                        </h3>
                        {item.description ? (
                          <p className="text-xs text-[#586760] mt-0.5 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        ) : null}
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#0e4a38]">
                            {formatRupiah(item.price)}
                          </span>

                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.id, 1)}
                              className="h-8.5 px-4 rounded-full bg-[#eaf3ee] hover:bg-[#dcebe3] text-[#0e4a38] text-xs font-bold transition active:scale-95"
                            >
                              + Tambah
                            </button>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.id, -1)}
                                className="h-8 w-8 rounded-full bg-[#f2ede4] flex items-center justify-center text-[#17211d] active:scale-95"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-6 text-center text-sm font-bold text-[#0e4a38]">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.id, 1)}
                                className="btn-emerald h-8 w-8 rounded-full flex items-center justify-center"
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
                        className="input-modern mt-3 w-full h-9.5 px-3.5 rounded-xl text-xs"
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
          <div key="step-6" className="space-y-5 animate-fade-up">
            <div>
              <h2 className="font-serif text-[26px] font-bold text-[#17211d] tracking-tight">
                Metode Pembayaran (Transfer DP)
              </h2>
              <p className="text-sm text-[#586760] mt-1">
                Transfer DP ke salah satu rekening di bawah ini, lalu unggah tangkapan layar bukti transfer untuk validasi admin.
              </p>
            </div>

            {/* Ringkasan Singkat */}
            <div className="rounded-3xl bg-gradient-to-br from-[#eef5f1] to-[#e4eee8] border border-[#d0e1d7] p-4 sm:p-5 space-y-2 text-sm shadow-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#4b6358]">Jadwal</span>
                <span className="font-semibold text-[#17211d] text-right">
                  {formatTanggalId(activeLock?.reservationDate ?? selectedDate)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#4b6358]">Area &amp; Kursi</span>
                <span className="font-semibold text-[#17211d] text-right">
                  {activeLock?.locationName} · {activeLock?.seatCount} kursi
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#4b6358]">Total Estimasi Menu</span>
                <span className="font-semibold text-[#17211d]">
                  {formatRupiah(subtotal)}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t border-[#cce0d4]">
                <span className="font-bold text-[#0e4a38]">
                  Saran Minimal DP ({settings.minDpPercent}%)
                </span>
                <span className="font-bold text-[#0e4a38] text-lg">
                  {formatRupiah(recommendedDp)}
                </span>
              </div>
            </div>

            {/* Daftar Nomor Rekening */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#586760] px-1">
                Pilih Nomor Rekening Tujuan
              </p>
              {bankAccounts.map((bank) => {
                const val = `${bank.bankName} - ${bank.accountNumber}`;
                const chosen = selectedBank === val;
                return (
                  <div
                    key={bank.id}
                    onClick={() => setSelectedBank(val)}
                    className={`rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer transition-all ${
                      chosen
                        ? "bg-white border-2 border-[#0e4a38] shadow-[0_10px_24px_-14px_rgba(11,63,48,0.28)]"
                        : "surface-card surface-card-hover"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0e4a38]">
                        Bank {bank.bankName}
                      </p>
                      <p className="text-lg sm:text-xl font-mono font-bold text-[#17211d] tracking-wide mt-0.5">
                        {bank.accountNumber}
                      </p>
                      <p className="text-xs text-[#586760]">
                        a.n. {bank.accountHolder}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopyAccount(bank);
                      }}
                      className="h-9.5 px-3.5 rounded-xl bg-[#f1ede5] hover:bg-[#e5dfd3] text-[#17211d] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition active:scale-95"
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
            <div className="surface-card rounded-[26px] p-5 sm:p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#17211d]">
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
                  className="input-modern w-full h-12 px-4 rounded-xl text-base font-bold"
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDpAmountInput(String(recommendedDp))}
                    className="rounded-full bg-[#eaf3ee] hover:bg-[#dcebe3] px-3.5 py-1.5 text-[11px] font-semibold text-[#0e4a38] transition"
                  >
                    DP {settings.minDpPercent}% ({formatRupiah(recommendedDp)})
                  </button>
                  {subtotal > recommendedDp ? (
                    <button
                      type="button"
                      onClick={() => setDpAmountInput(String(subtotal))}
                      className="rounded-full bg-[#f1ede5] hover:bg-[#e5dfd3] px-3.5 py-1.5 text-[11px] font-semibold text-[#4e5d56] transition"
                    >
                      Bayar Penuh ({formatRupiah(subtotal)})
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#17211d]">
                  Nama Pemilik Rekening Pengirim
                </label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Nama sesuai di bukti transfer"
                  className="input-modern w-full h-11.5 px-4 rounded-xl text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#17211d]">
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
                  className="w-full rounded-2xl border-2 border-dashed border-[#c9bfad] bg-[#faf8f4] hover:border-[#0e4a38] hover:bg-[#f4f8f5] p-5 flex flex-col items-center justify-center gap-2 transition"
                >
                  {uploadingProof ? (
                    <>
                      <Loader2 className="h-7 w-7 animate-spin text-[#0e4a38]" />
                      <span className="text-xs font-medium text-[#586760]">
                        Mengompresi &amp; mengunggah bukti transfer...
                      </span>
                    </>
                  ) : proofPreview ? (
                    <div className="w-full space-y-2">
                      <img
                        src={proofPreview}
                        alt="Preview bukti transfer"
                        className="w-full max-h-60 object-contain rounded-xl bg-white border border-[#e4ddd0]"
                      />
                      <p className="text-xs font-semibold text-[#0e4a38]">
                        ✓ Bukti transfer siap — ketuk untuk mengganti
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="h-12 w-12 rounded-2xl bg-[#eaf3ee] text-[#0e4a38] flex items-center justify-center shadow-xs">
                        <ImagePlus className="h-6 w-6" />
                      </div>
                      <span className="text-sm font-semibold text-[#17211d]">
                        Pilih Gambar / Screenshot Bukti TF
                      </span>
                      <span className="text-[11px] text-[#73827b]">
                        JPG, PNG, WebP · Otomatis dikompres agar ringan
                      </span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#17211d]">
                  Catatan Tambahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Contoh: Minta meja dekat jendela / kursi bayi..."
                  className="input-modern w-full px-3.5 py-2.5 rounded-xl text-sm resize-none"
                />
              </div>
            </div>
          </div>
        ) : null}

        <SiteFooter restaurantName={settings.restaurantName} />
      </main>

      {/* ==================== STICKY BOTTOM CTA BAR ==================== */}
      {step === 4 ? (
        <div className="fixed bottom-0 inset-x-0 z-30 glass-bar border-t border-[#e4ddd0]/90 shadow-[0_-10px_28px_-14px_rgba(11,63,48,0.18)] pb-safe">
          <div className="max-w-2xl mx-auto px-4 pt-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#17211d] truncate">
                {selectedLocation
                  ? `${selectedLocation.name} · ${seatCount} kursi`
                  : "Pilih area & kursi"}
              </p>
              <p className="text-[11px] text-[#586760]">
                Otomatis dikunci {settings.lockMinutes} menit
              </p>
            </div>
            <button
              type="button"
              disabled={!selectedLocation || locking}
              onClick={handleLockAndProceed}
              className="btn-emerald h-12 px-5 rounded-2xl disabled:opacity-50 text-sm font-semibold inline-flex items-center gap-2 shrink-0"
            >
              {locking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              Kunci &amp; Pilih Menu
            </button>
          </div>
        </div>
      ) : null}

      {step === 5 ? (
        <div className="fixed bottom-0 inset-x-0 z-30 glass-bar border-t border-[#e4ddd0]/90 shadow-[0_-10px_28px_-14px_rgba(11,63,48,0.18)] pb-safe">
          <div className="max-w-2xl mx-auto px-4 pt-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-[#586760]">
                {cartItems.reduce((s, i) => s + i.quantity, 0)} item dipilih
              </p>
              <p className="text-base font-bold text-[#0e4a38]">
                {formatRupiah(subtotal)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleGoToPayment}
              className="btn-emerald h-12 px-5 rounded-2xl text-sm font-semibold inline-flex items-center gap-2 shrink-0"
            >
              {cartItems.length > 0 ? "Lanjut Pembayaran" : "Lewati & Bayar DP"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {step === 6 ? (
        <div className="fixed bottom-0 inset-x-0 z-30 glass-bar border-t border-[#e4ddd0]/90 shadow-[0_-10px_28px_-14px_rgba(11,63,48,0.18)] pb-safe">
          <div className="max-w-2xl mx-auto px-4 pt-3">
            <button
              type="button"
              disabled={submitting || uploadingProof}
              onClick={handleSubmitReservation}
              className="btn-emerald w-full h-13 rounded-2xl disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan Reservasi...
                </>
              ) : (
                <>
                  Konfirmasi &amp; Lihat Bukti Pemesanan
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
