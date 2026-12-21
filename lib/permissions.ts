import type { AdminPermission, PublicAdminUser } from "./types";

export const ALL_ADMIN_PERMISSIONS: {
  id: AdminPermission;
  label: string;
  description: string;
}[] = [
  {
    id: "reservations",
    label: "Validasi Pesanan",
    description: "Cek bukti transfer, konfirmasi/batalkan pesanan & reminder WA.",
  },
  {
    id: "kitchen",
    label: "Ringkasan Besok",
    description: "Lihat & cetak rekap persiapan makanan dan minuman dapur.",
  },
  {
    id: "locations",
    label: "Kelompok Tempat",
    description: "Tambah, ubah, dan hapus foto area serta jumlah kursi.",
  },
  {
    id: "menu",
    label: "Menu & Poster",
    description: "Kelola buku menu, poster diskon khusus & daftar item menu.",
  },
  {
    id: "backup",
    label: "Backup & Pengaturan",
    description: "Backup spreadsheet, export CSV, rekening bank & jam operasional.",
  },
];

export const ALL_PERMISSION_IDS: AdminPermission[] = ALL_ADMIN_PERMISSIONS.map(
  (p) => p.id
);

export function getPermissionLabel(id: AdminPermission): string {
  return ALL_ADMIN_PERMISSIONS.find((p) => p.id === id)?.label ?? id;
}

export function hasAdminPermission(
  user: Pick<PublicAdminUser, "role" | "permissions" | "isActive"> | null | undefined,
  permission: AdminPermission
): boolean {
  if (!user || !user.isActive) return false;
  if (user.role === "master") return true;
  return user.permissions.includes(permission);
}

export function isMasterAdmin(
  user: Pick<PublicAdminUser, "role" | "isActive"> | null | undefined
): boolean {
  return Boolean(user && user.isActive && user.role === "master");
}
