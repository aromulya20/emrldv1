"use client";

import { useState } from "react";
import {
  BookOpen,
  Coffee,
  ExternalLink,
  FileText,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Tag,
  Trash2,
  Utensils,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { uploadAssetToServer, uploadImageToServer } from "@/lib/image-client";
import { isPdfAsset } from "@/lib/security";
import type {
  MenuCategory,
  MenuItem,
  PromoAsset,
  PromoAssetKind,
} from "@/lib/types";

interface MenuPromoTabProps {
  menuItems: MenuItem[];
  promoAssets: PromoAsset[];
  onRefresh: () => Promise<void>;
}

export default function MenuPromoTab({
  menuItems,
  promoAssets,
  onRefresh,
}: MenuPromoTabProps) {
  // Promo / Buku Menu state (supports Image & PDF!)
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoForm, setPromoForm] = useState<{
    id: string;
    kind: PromoAssetKind;
    title: string;
    description: string;
    imageUrl: string;
    fileType: "image" | "pdf";
    isActive: boolean;
    sortOrder: number;
  }>({
    id: "",
    kind: "menu_book",
    title: "",
    description: "",
    imageUrl: "",
    fileType: "image",
    isActive: true,
    sortOrder: 1,
  });
  const [uploadingPromo, setUploadingPromo] = useState(false);
  const [savingPromo, setSavingPromo] = useState(false);

  // Menu Item state
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuFilter, setMenuFilter] = useState<"all" | MenuCategory>("all");
  const [menuForm, setMenuForm] = useState<{
    id: string;
    category: MenuCategory;
    name: string;
    description: string;
    price: number;
    photoUrl: string;
    isAvailable: boolean;
    sortOrder: number;
  }>({
    id: "",
    category: "makanan",
    name: "",
    description: "",
    price: 45000,
    photoUrl: "",
    isAvailable: true,
    sortOrder: 1,
  });
  const [uploadingMenu, setUploadingMenu] = useState(false);
  const [savingMenu, setSavingMenu] = useState(false);

  const handlePromoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingPromo(true);
    try {
      const saved = await uploadAssetToServer(file, "promos");
      setPromoForm((prev) => ({
        ...prev,
        imageUrl: saved.url,
        fileType: saved.fileType,
      }));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal upload file.");
    } finally {
      setUploadingPromo(false);
    }
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoForm.imageUrl) {
      alert("File gambar atau PDF buku menu wajib diunggah.");
      return;
    }
    setSavingPromo(true);
    try {
      const res = await fetch("/api/admin/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(promoForm.id ? { id: promoForm.id } : {}),
          kind: promoForm.kind,
          title: promoForm.title,
          description: promoForm.description,
          imageUrl: promoForm.imageUrl,
          fileType: promoForm.fileType,
          isActive: promoForm.isActive,
          sortOrder: Number(promoForm.sortOrder),
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        alert(err.error || "Gagal menyimpan.");
        return;
      }
      setPromoOpen(false);
      await onRefresh();
    } finally {
      setSavingPromo(false);
    }
  };

  const handleMenuFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingMenu(true);
    try {
      const url = await uploadImageToServer(file, "menu");
      setMenuForm((prev) => ({ ...prev, photoUrl: url }));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal upload foto menu.");
    } finally {
      setUploadingMenu(false);
    }
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMenu(true);
    try {
      const res = await fetch("/api/admin/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(menuForm.id ? { id: menuForm.id } : {}),
          category: menuForm.category,
          name: menuForm.name,
          description: menuForm.description,
          price: Number(menuForm.price),
          photoUrl: menuForm.photoUrl,
          isAvailable: menuForm.isAvailable,
          sortOrder: Number(menuForm.sortOrder),
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        alert(err.error || "Gagal menyimpan menu.");
        return;
      }
      setMenuOpen(false);
      await onRefresh();
    } finally {
      setSavingMenu(false);
    }
  };

  const visibleMenu =
    menuFilter === "all"
      ? menuItems
      : menuItems.filter((m) => m.category === menuFilter);

  return (
    <div className="space-y-8">
      {/* SECTION 1: Buku Menu & Poster Diskon Khusus (Gambar & PDF!) */}
      <section className="space-y-4">
        <div className="surface-card rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#17211d] tracking-tight">
              Buku Menu & Poster Diskon (Gambar / PDF)
            </h2>
            <p className="text-xs sm:text-sm text-[#586760] mt-1">
              Unggah atau ubah buku menu dalam format <strong>Gambar (JPG/PNG/WebP)</strong> atau <strong>PDF</strong> — tampil langsung untuk pelanggan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPromoForm({
                id: "",
                kind: "menu_book",
                title: "",
                description: "",
                imageUrl: "",
                fileType: "image",
                isActive: true,
                sortOrder: promoAssets.length + 1,
              });
              setPromoOpen(true);
            }}
            className="h-10 px-4 rounded-xl bg-[#c48f45] hover:bg-[#a97934] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" /> Tambah Gambar / PDF
          </button>
        </div>

        {promoOpen ? (
          <form
            onSubmit={handleSavePromo}
            className="bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#1a2420]">
              {promoForm.id
                ? "Edit Buku Menu / Poster"
                : "Unggah Buku Menu / Poster Baru"}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">
                  Jenis Dokumen
                </label>
                <select
                  value={promoForm.kind}
                  onChange={(e) =>
                    setPromoForm({
                      ...promoForm,
                      kind: e.target.value as PromoAssetKind,
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                >
                  <option value="menu_book">Buku Menu (Gambar / PDF)</option>
                  <option value="discount_poster">
                    Poster Diskon Khusus (Gambar / PDF)
                  </option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Judul *</label>
                <input
                  type="text"
                  required
                  value={promoForm.title}
                  onChange={(e) =>
                    setPromoForm({ ...promoForm, title: e.target.value })
                  }
                  placeholder="Contoh: Buku Menu Emerald 2026"
                  className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">
                Keterangan Singkat
              </label>
              <input
                type="text"
                value={promoForm.description}
                onChange={(e) =>
                  setPromoForm({ ...promoForm, description: e.target.value })
                }
                placeholder="Syarat & ketentuan promo atau edisi buku menu..."
                className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold block">
                File Gambar (JPG/PNG/WebP) atau PDF (maks. 4 MB)
              </label>
              <div className="flex items-center gap-3 flex-wrap">
                {promoForm.imageUrl ? (
                  isPdfAsset(promoForm) ? (
                    <div className="flex items-center gap-2 rounded-xl bg-[#0f4c3a] text-white px-3.5 py-2.5 text-xs font-semibold">
                      <FileText className="h-4 w-4 text-[#f3cf92]" />
                      File PDF siap ditampilkan
                      <a
                        href={promoForm.imageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline inline-flex items-center gap-1 ml-1"
                      >
                        <ExternalLink className="h-3 w-3" /> Cek
                      </a>
                    </div>
                  ) : (
                    <img
                      src={promoForm.imageUrl}
                      alt="Preview"
                      className="h-20 w-28 rounded-xl object-cover border border-[#e6dfd3]"
                    />
                  )
                ) : null}

                <label className="h-10 px-3.5 rounded-xl bg-[#f4f1eb] hover:bg-[#e8e1d5] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  {uploadingPromo ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  {uploadingPromo
                    ? "Mengunggah..."
                    : promoForm.imageUrl
                      ? "Ganti File (Gambar / PDF)"
                      : "Pilih Gambar / PDF"}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handlePromoFile}
                    className="hidden"
                  />
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium ml-auto cursor-pointer">
                  <input
                    type="checkbox"
                    checked={promoForm.isActive}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, isActive: e.target.checked })
                    }
                  />
                  Tampilkan ke pelanggan
                </label>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={savingPromo || uploadingPromo}
                className="h-10 px-5 rounded-xl bg-[#0f4c3a] text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingPromo ? "Menyimpan..." : "Simpan"}
              </button>
              <button
                type="button"
                onClick={() => setPromoOpen(false)}
                className="h-10 px-4 rounded-xl bg-[#f4f1eb] text-[#5c6b64] text-xs font-semibold"
              >
                Batal
              </button>
            </div>
          </form>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {promoAssets.map((asset) => {
            const pdf = isPdfAsset(asset);
            return (
              <div
                key={asset.id}
                className="bg-white border border-[#e6dfd3] rounded-2xl overflow-hidden shadow-xs flex flex-col"
              >
                {pdf ? (
                  <div className="w-full h-36 bg-[#0f4c3a] text-white flex flex-col items-center justify-center gap-1.5 relative">
                    <FileText className="h-10 w-10 text-[#f3cf92]" />
                    <a
                      href={asset.imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold underline inline-flex items-center gap-1"
                    >
                      <ExternalLink className="h-3 w-3" /> Buka PDF
                    </a>
                    <span
                      className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        asset.isActive
                          ? "bg-emerald-500 text-white"
                          : "bg-gray-600 text-white"
                      }`}
                    >
                      {asset.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                ) : (
                  <div className="relative">
                    <img
                      src={asset.imageUrl}
                      alt={asset.title}
                      className="w-full h-36 object-cover bg-[#efe9de]"
                    />
                    <span
                      className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        asset.isActive
                          ? "bg-emerald-600 text-white"
                          : "bg-gray-600 text-white"
                      }`}
                    >
                      {asset.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                )}

                <div className="p-3.5 flex items-start justify-between gap-2 flex-1">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#8a5e1e]">
                        {asset.kind === "discount_poster" ? (
                          <>
                            <Tag className="h-3 w-3" /> Poster Diskon
                          </>
                        ) : (
                          <>
                            <BookOpen className="h-3 w-3" /> Buku Menu
                          </>
                        )}
                      </span>
                      {pdf ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          PDF
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs font-bold text-[#1a2420] mt-0.5 line-clamp-2">
                      {asset.title}
                    </p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setPromoForm({
                          id: asset.id,
                          kind: asset.kind,
                          title: asset.title,
                          description: asset.description,
                          imageUrl: asset.imageUrl,
                          fileType: pdf ? "pdf" : "image",
                          isActive: asset.isActive,
                          sortOrder: asset.sortOrder,
                        });
                        setPromoOpen(true);
                      }}
                      className="h-8 w-8 rounded-lg bg-[#f4f1eb] flex items-center justify-center"
                      aria-label="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm(`Hapus "${asset.title}"?`)) return;
                        await fetch(
                          `/api/admin/promos?id=${encodeURIComponent(asset.id)}`,
                          { method: "DELETE" }
                        );
                        await onRefresh();
                      }}
                      className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center"
                      aria-label="Hapus"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: Daftar Item Menu (Makanan & Minuman) */}
      <section className="space-y-4 pt-4 border-t border-[#e6dfd3]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-bold text-[#1a2420]">
              Daftar Item Menu (Pre-Order)
            </h2>
            <p className="text-xs text-[#5c6b64]">
              Dipisahkan antara makanan & minuman untuk ringkasan dapur otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMenuForm({
                id: "",
                category: "makanan",
                name: "",
                description: "",
                price: 45000,
                photoUrl: "",
                isAvailable: true,
                sortOrder: menuItems.length + 1,
              });
              setMenuOpen(true);
            }}
            className="h-10 px-4 rounded-xl bg-[#0f4c3a] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" /> Tambah Menu
          </button>
        </div>

        <div className="flex gap-2">
          {[
            { id: "all", label: `Semua (${menuItems.length})` },
            { id: "makanan", label: "Makanan" },
            { id: "minuman", label: "Minuman" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMenuFilter(t.id as typeof menuFilter)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                menuFilter === t.id
                  ? "bg-[#0f4c3a] text-white"
                  : "bg-[#f4f1eb] text-[#5c6b64]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {menuOpen ? (
          <form
            onSubmit={handleSaveMenu}
            className="bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">
                  Kategori
                </label>
                <select
                  value={menuForm.category}
                  onChange={(e) =>
                    setMenuForm({
                      ...menuForm,
                      category: e.target.value as MenuCategory,
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                >
                  <option value="makanan">Makanan</option>
                  <option value="minuman">Minuman</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">
                  Nama Menu *
                </label>
                <input
                  type="text"
                  required
                  value={menuForm.name}
                  onChange={(e) =>
                    setMenuForm({ ...menuForm, name: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">
                  Harga (Rp) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={menuForm.price}
                  onChange={(e) =>
                    setMenuForm({ ...menuForm, price: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">
                Deskripsi
              </label>
              <input
                type="text"
                value={menuForm.description}
                onChange={(e) =>
                  setMenuForm({ ...menuForm, description: e.target.value })
                }
                className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
              />
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              {menuForm.photoUrl ? (
                <img
                  src={menuForm.photoUrl}
                  alt="Preview"
                  className="h-14 w-14 rounded-lg object-cover border"
                />
              ) : null}
              <label className="h-9 px-3 rounded-xl bg-[#f4f1eb] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                {uploadingMenu ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                Upload Foto (Opsional)
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleMenuFile}
                  className="hidden"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium ml-auto">
                <input
                  type="checkbox"
                  checked={menuForm.isAvailable}
                  onChange={(e) =>
                    setMenuForm({ ...menuForm, isAvailable: e.target.checked })
                  }
                />
                Tersedia
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingMenu || uploadingMenu}
                className="h-10 px-5 rounded-xl bg-[#0f4c3a] text-white text-xs font-semibold"
              >
                {savingMenu ? "Menyimpan..." : "Simpan Menu"}
              </button>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="h-10 px-4 rounded-xl bg-[#f4f1eb] text-[#5c6b64] text-xs font-semibold"
              >
                Batal
              </button>
            </div>
          </form>
        ) : null}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleMenu.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-[#e6dfd3] rounded-2xl p-3.5 flex items-center gap-3"
            >
              {item.photoUrl ? (
                <img
                  src={item.photoUrl}
                  alt={item.name}
                  className="h-14 w-14 rounded-xl object-cover shrink-0"
                />
              ) : (
                <div className="h-14 w-14 rounded-xl bg-[#f4f1eb] flex items-center justify-center shrink-0 text-[#0f4c3a]">
                  {item.category === "makanan" ? (
                    <Utensils className="h-5 w-5" />
                  ) : (
                    <Coffee className="h-5 w-5" />
                  )}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      item.category === "makanan"
                        ? "bg-[#fbf6ee] text-[#8a5e1e]"
                        : "bg-[#e8f1ed] text-[#0f4c3a]"
                    }`}
                  >
                    {item.category}
                  </span>
                  {!item.isAvailable ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-200 text-gray-600">
                      Habis
                    </span>
                  ) : null}
                </div>
                <p className="text-sm font-bold text-[#1a2420] truncate mt-0.5">
                  {item.name}
                </p>
                <p className="text-xs font-semibold text-[#0f4c3a]">
                  {formatRupiah(item.price)}
                </p>
              </div>
              <div className="flex gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMenuForm({
                      id: item.id,
                      category: item.category,
                      name: item.name,
                      description: item.description,
                      price: item.price,
                      photoUrl: item.photoUrl,
                      isAvailable: item.isAvailable,
                      sortOrder: item.sortOrder,
                    });
                    setMenuOpen(true);
                  }}
                  className="h-8 w-8 rounded-lg bg-[#f4f1eb] flex items-center justify-center"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm(`Hapus menu "${item.name}"?`)) return;
                    await fetch(
                      `/api/admin/menu?id=${encodeURIComponent(item.id)}`,
                      { method: "DELETE" }
                    );
                    await onRefresh();
                  }}
                  className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
