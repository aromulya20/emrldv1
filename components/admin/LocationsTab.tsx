"use client";

import { useState } from "react";
import { ImagePlus, Loader2, Pencil, Plus, Trash2, Users } from "lucide-react";
import { uploadImageToServer } from "@/lib/image-client";
import type { LocationGroup } from "@/lib/types";

interface LocationsTabProps {
  locations: LocationGroup[];
  onRefresh: () => Promise<void>;
}

const EMPTY_FORM = {
  id: "",
  name: "",
  description: "",
  photoUrl: "",
  totalSeats: 12,
  isActive: true,
  sortOrder: 1,
};

export default function LocationsTab({ locations, onRefresh }: LocationsTabProps) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleOpenNew = () => {
    setForm({ ...EMPTY_FORM, sortOrder: locations.length + 1 });
    setError("");
    setEditing(true);
  };

  const handleEdit = (loc: LocationGroup) => {
    setForm({
      id: loc.id,
      name: loc.name,
      description: loc.description,
      photoUrl: loc.photoUrl,
      totalSeats: loc.totalSeats,
      isActive: loc.isActive,
      sortOrder: loc.sortOrder,
    });
    setError("");
    setEditing(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const url = await uploadImageToServer(file, "locations");
      setForm((prev) => ({ ...prev, photoUrl: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal unggah foto.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/admin/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          name: form.name,
          description: form.description,
          photoUrl: form.photoUrl,
          totalSeats: Number(form.totalSeats),
          isActive: form.isActive,
          sortOrder: Number(form.sortOrder),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan tempat.");
      setEditing(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Hapus kelompok tempat "${name}"?`)) return;
    await fetch(`/api/admin/locations?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#17211d] tracking-tight">
            Kelompok Tempat & Kursi
          </h2>
          <p className="text-xs sm:text-sm text-[#586760] mt-1">
            Tambahkan foto area, nama tempat, keterangan, dan jumlah kursi.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNew}
          className="btn-emerald h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" /> Tambah Tempat
        </button>
      </div>

      {editing ? (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-4 shadow-xs"
        >
          <h3 className="text-sm font-bold text-[#1a2420]">
            {form.id ? "Edit Kelompok Tempat" : "Tambah Kelompok Tempat Baru"}
          </h3>

          {error ? (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Nama Tempat *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: Rooftop Lounge"
                className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Jumlah Kursi *</label>
              <input
                type="number"
                required
                min={1}
                value={form.totalSeats}
                onChange={(e) =>
                  setForm({ ...form, totalSeats: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">Keterangan</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Deskripsi suasana, fasilitas AC/semi-outdoor, dll."
              className="w-full px-3 py-2 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Foto Tempat</label>
            <div className="flex items-center gap-3">
              {form.photoUrl ? (
                <img
                  src={form.photoUrl}
                  alt="Preview"
                  className="h-20 w-28 rounded-xl object-cover border border-[#e6dfd3]"
                />
              ) : null}
              <label className="h-10 px-3.5 rounded-xl bg-[#f4f1eb] hover:bg-[#e8e1d5] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                {uploading ? "Mengunggah..." : "Upload Foto"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            Aktif (tampil untuk pelanggan)
          </label>

          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              disabled={saving || uploading}
              className="h-10 px-5 rounded-xl bg-[#0f4c3a] text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Tempat"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-10 px-4 rounded-xl bg-[#f4f1eb] text-[#5c6b64] text-xs font-semibold"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {locations.map((loc) => (
          <div
            key={loc.id}
            className="bg-white border border-[#e6dfd3] rounded-2xl overflow-hidden shadow-xs flex flex-col"
          >
            <div className="h-36 bg-[#efe9de] relative">
              {loc.photoUrl ? (
                <img
                  src={loc.photoUrl}
                  alt={loc.name}
                  className="w-full h-full object-cover"
                />
              ) : null}
              <span
                className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                  loc.isActive
                    ? "bg-emerald-600 text-white"
                    : "bg-gray-600 text-white"
                }`}
              >
                {loc.isActive ? "Aktif" : "Nonaktif"}
              </span>
            </div>
            <div className="p-4 flex-1 flex flex-col">
              <h3 className="font-bold text-sm text-[#1a2420]">{loc.name}</h3>
              <p className="text-xs text-[#5c6b64] mt-1 line-clamp-2 flex-1">
                {loc.description || "-"}
              </p>
              <div className="mt-3 pt-3 border-t border-[#efe9de] flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0f4c3a]">
                  <Users className="h-3.5 w-3.5" /> {loc.totalSeats} kursi
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleEdit(loc)}
                    className="h-8 w-8 rounded-lg bg-[#f4f1eb] flex items-center justify-center text-[#1a2420]"
                    aria-label="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(loc.id, loc.name)}
                    className="h-8 w-8 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600"
                    aria-label="Hapus"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
