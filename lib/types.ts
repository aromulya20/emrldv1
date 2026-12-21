export type OperationalMode = "auto" | "force_open" | "force_closed";
export type MenuCategory = "makanan" | "minuman";
export type PromoAssetKind = "menu_book" | "discount_poster";
export type ReservationStatus = "pending" | "confirmed" | "cancelled";
export type AdminRole = "master" | "admin";
export type AdminPermission =
  | "reservations"
  | "kitchen"
  | "locations"
  | "menu"
  | "backup";

export interface AdminUser {
  id: string;
  username: string;
  fullName: string;
  role: AdminRole;
  permissions: AdminPermission[];
  passwordHash: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export type PublicAdminUser = Omit<AdminUser, "passwordHash">;

export interface RestaurantSettings {
  restaurantName: string;
  tagline: string;
  address: string;
  adminWhatsapp: string;
  minDpPercent: number;
  openHourWib: number;
  closeHourWib: number;
  lockMinutes: number;
  operationalMode: OperationalMode;
  googleSheetsWebhookUrl: string;
  googleSheetsBackupSecret: string;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  isActive: boolean;
  sortOrder: number;
}

export interface LocationGroup {
  id: string;
  name: string;
  description: string;
  photoUrl: string;
  totalSeats: number;
  isActive: boolean;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  category: MenuCategory;
  name: string;
  description: string;
  price: number;
  photoUrl: string;
  isAvailable: boolean;
  sortOrder: number;
}

export interface PromoAsset {
  id: string;
  kind: PromoAssetKind;
  title: string;
  description: string;
  imageUrl: string;
  fileType?: "image" | "pdf";
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface SeatLock {
  id: string;
  sessionToken: string;
  customerName: string;
  customerPhone: string;
  reservationDate: string;
  locationId: string;
  seatCount: number;
  expiresAt: string;
  createdAt: string;
}

export interface ReservationMenuItem {
  menuItemId: string;
  category: MenuCategory;
  name: string;
  price: number;
  quantity: number;
  notes: string;
}

export interface Reservation {
  id: string;
  code: string;
  customerName: string;
  customerPhone: string;
  reservationDate: string;
  locationId: string;
  locationName: string;
  seatCount: number;
  items: ReservationMenuItem[];
  subtotal: number;
  dpAmount: number;
  bankTarget: string;
  senderName: string;
  paymentProofUrl: string;
  status: ReservationStatus;
  adminNote: string;
  customerNote: string;
  reminderSentAt?: string;
  thankYouSentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackupLog {
  id: string;
  trigger: "scheduled" | "manual";
  status: "success" | "skipped" | "failed";
  rowCount: number;
  destination: string;
  message: string;
  executionId: string;
  createdAt: string;
}

export interface LocalDbSchema {
  settings: RestaurantSettings;
  bankAccounts: BankAccount[];
  locations: LocationGroup[];
  menuItems: MenuItem[];
  promoAssets: PromoAsset[];
  seatLocks: SeatLock[];
  reservations: Reservation[];
  backupLogs: BackupLog[];
  adminUsers?: AdminUser[];
}

export interface DateQuotaSummary {
  date: string;
  totalCapacity: number;
  reservedSeats: number;
  lockedSeats: number;
  availableSeats: number;
}

export interface LocationAvailability extends LocationGroup {
  reservedSeats: number;
  lockedSeats: number;
  availableSeats: number;
}

export interface OperationalStatus {
  isOpen: boolean;
  mode: OperationalMode;
  currentTimeWib: string;
  currentHourWib: number;
  currentMinuteWib: number;
  openHourWib: number;
  closeHourWib: number;
  message: string;
}
