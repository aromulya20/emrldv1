import type {
  BackupLog,
  BankAccount,
  LocationGroup,
  MenuItem,
  OperationalStatus,
  PromoAsset,
  PublicAdminUser,
  Reservation,
  RestaurantSettings,
  SeatLock,
} from "@/lib/types";

export interface AdminOverviewData {
  currentUser: PublicAdminUser;
  adminUsers: PublicAdminUser[];
  settings: RestaurantSettings;
  operational: OperationalStatus;
  todayWib: string;
  tomorrowWib: string;
  storageMode: {
    database: "neon-postgres" | "local-json";
    uploads: "vercel-blob" | "local-disk";
    blobEnvKeys?: string[];
  };
  activeLocksCount: number;
  activeLocks: SeatLock[];
  bankAccounts: BankAccount[];
  locations: LocationGroup[];
  menuItems: MenuItem[];
  promoAssets: PromoAsset[];
  reservations: Reservation[];
  backupLogs: BackupLog[];
}
