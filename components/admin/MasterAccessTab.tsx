"use client";

import { useMemo, useState } from "react";
import {
  Check,
  KeyRound,
  Pencil,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import {
  ALL_ADMIN_PERMISSIONS,
  ALL_PERMISSION_IDS,
  getPermissionLabel,
} from "@/lib/permissions";
import { formatDateTimeWib } from "@/lib/time";
import type { AdminPermission, AdminRole, PublicAdminUser } from "@/lib/types";

interface MasterAccessTabProps {
  currentUser: PublicAdminUser;
  adminUsers: PublicAdminUser[];
  onRefresh: () => Promise<void>;
}

interface UserFormState {
  id: string;
  fullName: string;
  username: string;
  password: string;
  role: AdminRole;
  permissions: AdminPermission[];
  isActive: boolean;
}

const EMPTY_FORM: UserFormState = {
  id: "",
  fullName: "",
  username: "",
  password: "",
  role: "admin",
  permissions: ["reservations", "kitchen"],
  isActive: true,
};

export default function MasterAccessTab({
  currentUser,
  adminUsers,
  onRefresh,
}: MasterAccessTabProps) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const stats = useMemo(() => {
    const active = adminUsers.filter((u) => u.isActive).length;
    const masters = adminUsers.filter((u) => u.role === "master").length;
    return {
      total: adminUsers.length,
      masters,
      active,
      inactive: adminUsers.length - active,
    };
  }, [adminUsers]);

  const handleOpenNew = () => {
    setForm(EMPTY_FORM);
    setError("");
    setFeedback("");
    setEditing(true);
  };

  const handleEdit = (user: PublicAdminUser) => {
    setForm({
      id: user.id,
      fullName: user.fullName,
      username: user.username,
      password: "",
      role: user.role,
      permissions:
        user.role === "master" ? [...ALL_PERMISSION_IDS] : [...user.permissions],
      isActive: user.isActive,
    });
    setError("");
    setFeedback("");
    setEditing(true);
  };

  const togglePermission = (perm: AdminPermission) => {
    setForm((prev) => {
      if (prev.role === "master") return prev;
      const exists = prev.permissions.includes(perm);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((p) => p !== perm)
          : [...prev.permissions, perm],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFeedback("");

    if (!form.id && form.password.length < 6) {
      setError("Password user baru minimal 6 karakter.");
      return;
    }
    if (form.id && form.password && form.password.length < 6) {
      setError("Password baru minimal 6 karakter.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          fullName: form.fullName,
          username: form.username,
          role: form.role,
          permissions:
            form.role === "master" ? [...ALL_PERMISSION_IDS] : form.permissions,
          ...(form.password ? { password: form.password } : {}),
          isActive: form.isActive,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan user admin.");
      }
      setEditing(false);
      setFeedback(
        form.id
          ? `Akun @${form.username.toLowerCase()} berhasil diperbarui.`
          : `Akun @${form.username.toLowerCase()} berhasil ditambahkan.`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan user.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (user: PublicAdminUser) => {
    setError("");
    setFeedback("");
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: user.id,
          fullName: user.fullName,
          username: user.username,
          role: user.role,
          permissions: user.permissions,
          isActive: !user.isActive,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Gagal mengubah status.");
      setFeedback(
        `Akun @${user.username} ${!user.isActive ? "diaktifkan" : "dinonaktifkan"}.`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah status.");
    }
  };

  const handleDelete = async (user: PublicAdminUser) => {
    if (!confirm(`Hapus permanen akun admin "@${user.username}"?`)) return;
    setError("");
    setFeedback("");
    try {
      const res = await fetch(
        `/api/admin/users?id=${encodeURIComponent(user.id)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Gagal menghapus akun.");
      setFeedback(`Akun @${user.username} berhasil dihapus.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus akun.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="surface-card rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#17211d] tracking-tight flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-[#faf3e6] border border-[#ebd9b8] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5 text-[#b5802e]" />
            </span>
            Master Akses & User Admin
          </h2>
          <p className="text-xs sm:text-sm text-[#586760] mt-1">
            Kelola seluruh akun pengguna admin, reset password, aktif/nonaktif, dan atur hak akses setiap menu.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNew}
          className="btn-emerald h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Tambah User Admin
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-[#e6dfd3] rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-[#5c6b64]">Total User</p>
          <p className="text-xl font-bold text-[#1a2420] mt-0.5">{stats.total}</p>
        </div>
        <div className="bg-white border border-[#efe2cc] rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-[#8a5e1e]">Master Admin</p>
          <p className="text-xl font-bold text-[#8a5e1e] mt-0.5">{stats.masters}</p>
        </div>
        <div className="bg-white border border-[#dce6e0] rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-emerald-700">Akun Aktif</p>
          <p className="text-xl font-bold text-emerald-700 mt-0.5">{stats.active}</p>
        </div>
        <div className="bg-white border border-[#e6dfd3] rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-[#5c6b64]">Nonaktif</p>
          <p className="text-xl font-bold text-rose-700 mt-0.5">{stats.inactive}</p>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 font-medium">
          {error}
        </div>
      ) : null}

      {feedback ? (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 font-medium inline-flex items-center gap-1.5">
          <Check className="h-4 w-4" />
          {feedback}
        </div>
      ) : null}

      {/* Form Create / Edit */}
      {editing ? (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1a2420]">
              {form.id ? `Edit User @${form.username}` : "Tambah User Admin Baru"}
            </h3>
            <span className="text-[11px] text-[#7a8680]">
              Password di-hash aman (scrypt)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold block mb-1">
                Nama Lengkap *
              </label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Contoh: Dini Kasir / Budi Manajer"
                className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">
                Username Login *
              </label>
              <input
                type="text"
                required
                value={form.username}
                onChange={(e) =>
                  setForm({
                    ...form,
                    username: e.target.value.toLowerCase().replace(/\s+/g, ""),
                  })
                }
                placeholder="contoh: kasir1"
                className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">
                {form.id ? "Password Baru (opsional)" : "Password *"}
              </label>
              <input
                type="password"
                required={!form.id}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={
                  form.id
                    ? "Kosongkan jika tidak ganti password"
                    : "Minimal 6 karakter"
                }
                className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">
                Role / Tingkatan Akses
              </label>
              <select
                value={form.role}
                onChange={(e) => {
                  const nextRole = e.target.value as AdminRole;
                  setForm({
                    ...form,
                    role: nextRole,
                    permissions:
                      nextRole === "master"
                        ? [...ALL_PERMISSION_IDS]
                        : form.permissions,
                  });
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm"
              >
                <option value="admin">Admin Operasional (Akses Terpilih)</option>
                <option value="master">Master Admin (Akses Penuh + Kelola User)</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#1a2420]">
              Hak Akses Menu
            </p>
            {form.role === "master" ? (
              <p className="text-xs text-[#8a5e1e] bg-[#fbf6ee] border border-[#efe2cc] rounded-xl px-3.5 py-2.5">
                Master Admin otomatis memiliki akses penuh ke seluruh menu termasuk{" "}
                <strong>Master Akses</strong>.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_ADMIN_PERMISSIONS.map((perm) => {
                  const checked = form.permissions.includes(perm.id);
                  return (
                    <label
                      key={perm.id}
                      className={`rounded-xl border p-3 flex items-start gap-2.5 cursor-pointer transition ${
                        checked
                          ? "border-[#0f4c3a] bg-[#f4f7f5]"
                          : "border-[#e6dfd3] bg-[#faf8f4]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermission(perm.id)}
                        className="mt-0.5 rounded border-[#dcd4c6] text-[#0f4c3a]"
                      />
                      <div>
                        <p className="text-xs font-bold text-[#1a2420]">
                          {perm.label}
                        </p>
                        <p className="text-[11px] text-[#5c6b64]">
                          {perm.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            Akun aktif (dapat login ke panel admin)
          </label>

          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-xl bg-[#0f4c3a] text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan User"}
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

      {/* List of Admin Users */}
      <div className="space-y-3">
        {adminUsers.map((user) => {
          const isSelf = user.id === currentUser.id;
          return (
            <div
              key={user.id}
              className={`bg-white border rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs ${
                user.isActive ? "border-[#e6dfd3]" : "border-[#e6dfd3] opacity-75"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-[#1a2420]">
                      {user.fullName}
                    </h3>
                    {isSelf ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#e8f1ed] text-[#0f4c3a]">
                        Akun Anda
                      </span>
                    ) : null}
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        user.role === "master"
                          ? "bg-[#fbf6ee] border border-[#e7d6b8] text-[#8a5e1e]"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {user.role === "master" ? (
                        <ShieldCheck className="h-3 w-3" />
                      ) : (
                        <Shield className="h-3 w-3" />
                      )}
                      {user.role === "master" ? "Master" : "Admin"}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        user.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {user.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                  <p className="text-xs text-[#5c6b64] font-mono">
                    @{user.username}
                    <span className="font-sans text-[#7a8680]">
                      {" "}
                      · Login terakhir:{" "}
                      {user.lastLoginAt
                        ? formatDateTimeWib(user.lastLoginAt)
                        : "Belum pernah login"}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleEdit(user)}
                    className="h-8 px-3 rounded-lg bg-[#f4f1eb] hover:bg-[#e8e1d5] text-[#1a2420] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit / Password
                  </button>

                  {!isSelf ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(user)}
                        className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                          user.isActive
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        }`}
                      >
                        {user.isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5" /> Nonaktifkan
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" /> Aktifkan
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDelete(user)}
                        className="h-8 w-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center"
                        aria-label={`Hapus ${user.username}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#efe9de]">
                {user.role === "master" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fbf6ee] text-[#8a5e1e] text-[11px] font-semibold">
                    <KeyRound className="h-3 w-3" />
                    Semua Menu & Master Akses
                  </span>
                ) : user.permissions.length === 0 ? (
                  <span className="text-[11px] text-rose-700 font-medium">
                    Belum ada izin menu yang diberikan.
                  </span>
                ) : (
                  user.permissions.map((perm) => (
                    <span
                      key={perm}
                      className="px-2.5 py-1 rounded-full bg-[#f4f7f5] border border-[#dce6e0] text-[#0f4c3a] text-[11px] font-medium"
                    >
                      {getPermissionLabel(perm)}
                    </span>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
