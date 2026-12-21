"use client";

import { useState } from "react";
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { GOOGLE_APPS_SCRIPT_TEMPLATE } from "@/lib/apps-script-template";
import { formatDateTimeWib } from "@/lib/time";
import type {
  BackupLog,
  BankAccount,
  OperationalMode,
  OperationalStatus,
  RestaurantSettings,
} from "@/lib/types";

interface BackupSettingsTabProps {
  settings: RestaurantSettings;
  operational: OperationalStatus;
  storageMode: { database: string; uploads: string };
  bankAccounts: BankAccount[];
  backupLogs: BackupLog[];
  onRefresh: () => Promise<void>;
}

export default function BackupSettingsTab({
  settings,
  operational,
  storageMode,
  bankAccounts,
  backupLogs,
  onRefresh,
}: BackupSettingsTabProps) {
  const [form, setForm] = useState<RestaurantSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [runningBackup, setRunningBackup] = useState(false);
  const [backupMsg, setBackupMsg] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);

  // Full CRUD for Bank Accounts
  const [bankForm, setBankForm] = useState({
    id: "",
    bankName: "",
    accountNumber: "",
    accountHolder: "",
    isActive: true,
    sortOrder: bankAccounts.length + 1,
  });

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSavedOk(false);
    setSettingsError("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantName: form.restaurantName,
          tagline: form.tagline,
          address: form.address,
          adminWhatsapp: form.adminWhatsapp,
          minDpPercent: Number(form.minDpPercent),
          openHourWib: Number(form.openHourWib),
          closeHourWib: Number(form.closeHourWib),
          lockMinutes: Number(form.lockMinutes),
          operationalMode: form.operationalMode,
          googleSheetsWebhookUrl: form.googleSheetsWebhookUrl,
          googleSheetsBackupSecret: form.googleSheetsBackupSecret,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setSettingsError(err.error || "Gagal menyimpan pengaturan.");
        return;
      }
      setSavedOk(true);
      await onRefresh();
      setTimeout(() => setSavedOk(false), 3000);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleManualBackup = async () => {
    setRunningBackup(true);
    setBackupMsg("");
    try {
      const res = await fetch("/api/admin/backup", { method: "POST" });
      const data = (await res.json()) as { log?: BackupLog; error?: string };
      if (!res.ok) throw new Error(data.error || "Backup gagal.");
      setBackupMsg(data.log?.message || "Backup selesai.");
      await onRefresh();
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : "Backup gagal.");
    } finally {
      setRunningBackup(false);
    }
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/banks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(bankForm.id ? { id: bankForm.id } : {}),
        bankName: bankForm.bankName,
        accountNumber: bankForm.accountNumber,
        accountHolder: bankForm.accountHolder,
        isActive: bankForm.isActive,
        sortOrder: Number(bankForm.sortOrder),
      }),
    });
    if (res.ok) {
      setBankForm({
        id: "",
        bankName: "",
        accountNumber: "",
        accountHolder: "",
        isActive: true,
        sortOrder: bankAccounts.length + 2,
      });
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-3xl p-5 sm:p-6">
        <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#17211d] tracking-tight">
          Backup Spreadsheet & Pengaturan
        </h2>
        <p className="text-xs sm:text-sm text-[#586760] mt-1">
          Backup otomatis berjalan <strong>2× sehari (12:00 WIB &amp; 22:00 WIB)</strong> tanpa perlu setting ulang, ditambah export Excel berdesain rapi dengan filter.
        </p>
      </div>

      {/* System Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#e6dfd3] rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-[#5c6b64]">Status Operasional</p>
          <p className={`text-sm font-bold mt-1 ${operational.isOpen ? "text-emerald-700" : "text-rose-700"}`}>
            {operational.isOpen ? "DIBUKA" : "TUTUP"} ({operational.currentTimeWib} WIB)
          </p>
          <p className="text-[11px] text-[#7a8680] mt-0.5">
            Reguler: {String(settings.openHourWib).padStart(2, "0")}:00 – {String(settings.closeHourWib).padStart(2, "0")}:00 WIB
          </p>
        </div>
        <div className="bg-white border border-[#e6dfd3] rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-[#5c6b64]">Database & Storage</p>
          <p className="text-sm font-bold text-[#0f4c3a] mt-1">
            {storageMode.database === "neon-postgres" ? "Neon Postgres" : "Local JSON (Dev)"}
          </p>
          <p className="text-[11px] text-[#7a8680] mt-0.5">
            Upload: {storageMode.uploads === "vercel-blob" ? "Vercel Blob" : "Local Disk"}
          </p>
        </div>
        <div className="bg-white border border-[#efe2cc] rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-[#8a5e1e]">Jadwal Backup Otomatis</p>
          <p className="text-sm font-bold text-[#8a5e1e] mt-1">
            12:00 &amp; 22:00 WIB
          </p>
          <p className="text-[11px] text-[#7a6342] mt-0.5">
            Otomatis 2× sehari (Asia/Jakarta)
          </p>
        </div>
      </div>

      {/* Backup Actions */}
      <section className="bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#1a2420]">
              Export Laporan Spreadsheet &amp; Backup Google Sheets
            </h3>
            <p className="text-xs text-[#5c6b64]">
              Unduh Excel berdesain rapi (KPI + warna status + filter) atau kirim backup langsung ke Google Sheets.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/admin/backup/excel"
              className="h-9 px-3.5 rounded-xl bg-[#0f4c3a] hover:bg-[#0a3629] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel (.xls)
            </a>
            <a
              href="/api/admin/backup/csv"
              className="h-9 px-3.5 rounded-xl bg-[#f4f1eb] hover:bg-[#e8e1d5] text-[#1a2420] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </a>
            <button
              type="button"
              disabled={runningBackup}
              onClick={() => void handleManualBackup()}
              className="h-9 px-4 rounded-xl bg-[#c48f45] hover:bg-[#a97934] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {runningBackup ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudUpload className="h-3.5 w-3.5" />
              )}
              Backup Sekarang ke Sheets
            </button>
          </div>
        </div>

        {backupMsg ? (
          <div className="rounded-xl bg-[#f4f7f5] border border-[#dce6e0] px-3.5 py-2.5 text-xs text-[#0f4c3a] font-medium">
            {backupMsg}
          </div>
        ) : null}

        {backupLogs.length > 0 ? (
          <div className="space-y-1.5 pt-2 border-t border-[#efe9de]">
            <p className="text-[11px] font-bold uppercase text-[#5c6b64]">
              Riwayat Backup Terbaru
            </p>
            {backupLogs.slice(0, 8).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#faf8f4] rounded-xl px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      log.status === "success"
                        ? "bg-emerald-100 text-emerald-800"
                        : log.status === "skipped"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {log.status}
                  </span>
                  <span className="font-medium text-[#1a2420]">{log.message}</span>
                </div>
                <span className="text-[11px] text-[#7a8680]">
                  {log.destination} · {log.rowCount} baris · {formatDateTimeWib(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Main Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-4"
      >
        <h3 className="text-sm font-bold text-[#1a2420]">
          Pengaturan Restoran, Jam Operasional &amp; Webhook Google Sheets
        </h3>

        {settingsError ? (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
            {settingsError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold block mb-1">Nama Restoran</label>
            <input
              type="text"
              value={form.restaurantName}
              onChange={(e) => setForm({ ...form, restaurantName: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Nomor WA Admin (628...)</label>
            <input
              type="text"
              value={form.adminWhatsapp}
              onChange={(e) => setForm({ ...form, adminWhatsapp: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold block mb-1">Alamat Restoran</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Saran Minimal DP (%)</label>
            <input
              type="number"
              min={10}
              max={100}
              value={form.minDpPercent}
              onChange={(e) => setForm({ ...form, minDpPercent: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Durasi Lock Kursi (Menit)</label>
            <input
              type="number"
              min={5}
              max={30}
              value={form.lockMinutes}
              onChange={(e) => setForm({ ...form, lockMinutes: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Jam Buka (WIB)</label>
            <input
              type="number"
              min={0}
              max={23}
              value={form.openHourWib}
              onChange={(e) => setForm({ ...form, openHourWib: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Jam Tutup (WIB)</label>
            <input
              type="number"
              min={1}
              max={24}
              value={form.closeHourWib}
              onChange={(e) => setForm({ ...form, closeHourWib: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold block mb-1">
              Mode Operasional
            </label>
            <select
              value={form.operationalMode}
              onChange={(e) =>
                setForm({ ...form, operationalMode: e.target.value as OperationalMode })
              }
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
            >
              <option value="auto">Otomatis (Buka 05:00 – 22:00 WIB, Tutup 22:00 – 05:00 WIB)</option>
              <option value="force_open">Paksa Buka (override sementara)</option>
              <option value="force_closed">Paksa Tutup (maintenance)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold block mb-1">
              URL Google Apps Script Web App (Backup Otomatis 12:00 &amp; 22:00 WIB)
            </label>
            <input
              type="url"
              value={form.googleSheetsWebhookUrl}
              onChange={(e) =>
                setForm({ ...form, googleSheetsWebhookUrl: e.target.value })
              }
              placeholder="https://script.google.com/macros/s/..../exec"
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold block mb-1">
              Secret Backup (Opsional)
            </label>
            <input
              type="text"
              value={form.googleSheetsBackupSecret}
              onChange={(e) =>
                setForm({ ...form, googleSheetsBackupSecret: e.target.value })
              }
              placeholder="Harus sama dengan expectedSecret di Apps Script"
              className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs font-mono"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={savingSettings}
            className="h-10 px-5 rounded-xl bg-[#0f4c3a] text-white text-xs font-semibold"
          >
            {savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}
          </button>
          {savedOk ? (
            <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
              <Check className="h-3.5 w-3.5" /> Tersimpan!
            </span>
          ) : null}
        </div>
      </form>

      {/* Bank Accounts Full CRUD */}
      <section className="bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-[#1a2420]">
          Daftar Nomor Rekening Tujuan Transfer
        </h3>
        <div className="space-y-2">
          {bankAccounts.map((bank) => (
            <div
              key={bank.id}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                bank.isActive
                  ? "bg-[#faf8f4] border-[#ede7dc]"
                  : "bg-gray-50 border-gray-200 opacity-70"
              }`}
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="font-bold text-[#0f4c3a]">{bank.bankName}</p>
                  {!bank.isActive ? (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-gray-200 text-gray-700">
                      Nonaktif
                    </span>
                  ) : null}
                </div>
                <p className="font-mono font-semibold text-sm text-[#1a2420]">
                  {bank.accountNumber}
                </p>
                <p className="text-[#5c6b64]">a.n. {bank.accountHolder}</p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setBankForm({
                      id: bank.id,
                      bankName: bank.bankName,
                      accountNumber: bank.accountNumber,
                      accountHolder: bank.accountHolder,
                      isActive: bank.isActive,
                      sortOrder: bank.sortOrder,
                    })
                  }
                  className="h-8 w-8 rounded-lg bg-[#f4f1eb] flex items-center justify-center"
                  aria-label="Edit rekening"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm(`Hapus rekening ${bank.bankName}?`)) return;
                    await fetch(`/api/admin/banks?id=${encodeURIComponent(bank.id)}`, {
                      method: "DELETE",
                    });
                    await onRefresh();
                  }}
                  className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center"
                  aria-label="Hapus rekening"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleSaveBank} className="space-y-2.5 pt-3 border-t border-[#efe9de]">
          <p className="text-xs font-semibold text-[#5c6b64]">
            {bankForm.id ? `Edit Rekening ${bankForm.bankName}` : "Tambah Rekening Baru"}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              required
              placeholder="Bank (mis. BNI)"
              value={bankForm.bankName}
              onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
              className="h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs"
            />
            <input
              type="text"
              required
              placeholder="No. Rekening"
              value={bankForm.accountNumber}
              onChange={(e) =>
                setBankForm({ ...bankForm, accountNumber: e.target.value })
              }
              className="h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs"
            />
            <input
              type="text"
              required
              placeholder="Atas Nama"
              value={bankForm.accountHolder}
              onChange={(e) =>
                setBankForm({ ...bankForm, accountHolder: e.target.value })
              }
              className="h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs"
            />
            <div className="flex gap-1.5">
              <button
                type="submit"
                className="flex-1 h-10 px-3 rounded-xl bg-[#0f4c3a] text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                {bankForm.id ? "Simpan" : "Tambah"}
              </button>
              {bankForm.id ? (
                <button
                  type="button"
                  onClick={() =>
                    setBankForm({
                      id: "",
                      bankName: "",
                      accountNumber: "",
                      accountHolder: "",
                      isActive: true,
                      sortOrder: bankAccounts.length + 1,
                    })
                  }
                  className="h-10 px-3 rounded-xl bg-[#f4f1eb] text-[#5c6b64] text-xs font-semibold"
                >
                  Batal
                </button>
              ) : null}
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#5c6b64] cursor-pointer">
            <input
              type="checkbox"
              checked={bankForm.isActive}
              onChange={(e) =>
                setBankForm({ ...bankForm, isActive: e.target.checked })
              }
            />
            Rekening aktif (tampil di halaman pembayaran pelanggan)
          </label>
        </form>
      </section>

      {/* Upgraded Google Apps Script Copy Template */}
      <section className="bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1a2420]">
              Kode Google Apps Script v2 (3 Tab: Ringkasan, Data_Reservasi + Filter, Riwayat_Backup)
            </h3>
            <p className="text-xs text-[#5c6b64]">
              Cukup pasang <strong>sekali saja</strong>: buka Google Sheets → Extensions → Apps Script → tempel kode ini → Deploy as Web App (Anyone) → paste URL di atas. Backup otomatis jalan setiap hari jam <strong>12:00 &amp; 22:00 WIB</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
              setCopiedScript(true);
              setTimeout(() => setCopiedScript(false), 2000);
            }}
            className="h-8 px-3 rounded-lg bg-[#0f4c3a] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
          >
            {copiedScript ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedScript ? "Tersalin!" : "Salin Kode v2"}
          </button>
        </div>
        <pre className="text-[11px] bg-[#1a2420] text-[#e6f0ec] p-4 rounded-xl overflow-x-auto leading-relaxed max-h-80">
          {GOOGLE_APPS_SCRIPT_TEMPLATE}
        </pre>
      </section>
    </div>
  );
}
