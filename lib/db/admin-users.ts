import crypto from "crypto";
import { hashPassword, verifyPassword } from "../password";
import { ALL_PERMISSION_IDS } from "../permissions";
import type {
  AdminPermission,
  AdminRole,
  AdminUser,
  LocalDbSchema,
  PublicAdminUser,
} from "../types";
import { mutateDb, readDb } from "./index";

export function toPublicAdminUser(user: AdminUser): PublicAdminUser {
  const { passwordHash: _ignored, ...rest } = user;
  void _ignored;
  return {
    ...rest,
    permissions: rest.role === "master" ? [...ALL_PERMISSION_IDS] : rest.permissions,
  };
}

function getEnvMasterCredentials() {
  return {
    username: (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase(),
    password: (process.env.ADMIN_PASSWORD || "emerald-admin-2026").trim(),
  };
}

function ensureAdminUsersArray(db: LocalDbSchema): {
  users: AdminUser[];
  seeded: boolean;
} {
  let seeded = false;
  if (!Array.isArray(db.adminUsers)) {
    db.adminUsers = [];
  }

  const hasActiveMaster = db.adminUsers.some(
    (u) => u.role === "master" && u.isActive
  );

  if (db.adminUsers.length === 0 || !hasActiveMaster) {
    const envMaster = getEnvMasterCredentials();
    const existingByUsername = db.adminUsers.find(
      (u) => u.username.toLowerCase() === envMaster.username
    );
    const nowIso = new Date().toISOString();

    if (existingByUsername) {
      existingByUsername.role = "master";
      existingByUsername.isActive = true;
      existingByUsername.permissions = [...ALL_PERMISSION_IDS];
      existingByUsername.updatedAt = nowIso;
    } else {
      db.adminUsers.unshift({
        id: "usr-master-default",
        username: envMaster.username,
        fullName: "Master Administrator",
        role: "master",
        permissions: [...ALL_PERMISSION_IDS],
        passwordHash: hashPassword(envMaster.password),
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    seeded = true;
  }

  return { users: db.adminUsers, seeded };
}

async function ensureSeededAdminUsers(): Promise<AdminUser[]> {
  const db = await readDb();
  if (
    Array.isArray(db.adminUsers) &&
    db.adminUsers.some((u) => u.role === "master" && u.isActive)
  ) {
    return db.adminUsers;
  }

  return mutateDb((state) => {
    const { users } = ensureAdminUsersArray(state);
    return users;
  });
}

export async function listAdminUsers(): Promise<PublicAdminUser[]> {
  const users = await ensureSeededAdminUsers();
  return [...users]
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === "master" ? -1 : 1;
      return a.createdAt.localeCompare(b.createdAt);
    })
    .map(toPublicAdminUser);
}

export async function getActiveAdminUserById(
  id: string
): Promise<PublicAdminUser | null> {
  const users = await ensureSeededAdminUsers();
  const user = users.find((u) => u.id === id && u.isActive);
  return user ? toPublicAdminUser(user) : null;
}

export async function authenticateAdminUser(
  usernameInput: string,
  passwordInput: string
): Promise<PublicAdminUser | null> {
  const username = usernameInput.trim().toLowerCase();
  if (!username || !passwordInput) return null;

  await ensureSeededAdminUsers();

  return mutateDb((db) => {
    const { users } = ensureAdminUsersArray(db);
    const user = users.find((u) => u.username.toLowerCase() === username);
    if (!user || !user.isActive) return null;

    if (!verifyPassword(passwordInput, user.passwordHash)) {
      return null;
    }

    user.lastLoginAt = new Date().toISOString();
    return toPublicAdminUser(user);
  });
}

function countActiveMasters(users: AdminUser[], excludeId?: string): number {
  return users.filter(
    (u) => u.role === "master" && u.isActive && u.id !== excludeId
  ).length;
}

export async function upsertAdminUser(
  input: {
    id?: string;
    username: string;
    fullName: string;
    role: AdminRole;
    permissions: AdminPermission[];
    password?: string;
    isActive: boolean;
  },
  actorId: string
): Promise<PublicAdminUser> {
  const normalizedUsername = input.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(normalizedUsername)) {
    throw new Error(
      "Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau strip)."
    );
  }

  return mutateDb((db) => {
    const { users } = ensureAdminUsersArray(db);
    const nowIso = new Date().toISOString();

    const cleanPermissions: AdminPermission[] =
      input.role === "master"
        ? [...ALL_PERMISSION_IDS]
        : Array.from(
            new Set(
              input.permissions.filter((p) => ALL_PERMISSION_IDS.includes(p))
            )
          );

    if (input.id) {
      const idx = users.findIndex((u) => u.id === input.id);
      if (idx === -1) {
        throw new Error("User admin tidak ditemukan.");
      }

      const duplicate = users.find(
        (u) =>
          u.id !== input.id && u.username.toLowerCase() === normalizedUsername
      );
      if (duplicate) {
        throw new Error(`Username "${normalizedUsername}" sudah dipakai.`);
      }

      // Prevent locking yourself out
      if (input.id === actorId) {
        if (!input.isActive) {
          throw new Error("Anda tidak dapat menonaktifkan akun Anda sendiri.");
        }
        if (input.role !== "master") {
          throw new Error(
            "Anda tidak dapat menurunkan role Master dari akun Anda sendiri."
          );
        }
      }

      // Always keep at least one active master
      const current = users[idx];
      if (
        current.role === "master" &&
        current.isActive &&
        (input.role !== "master" || !input.isActive) &&
        countActiveMasters(users, current.id) === 0
      ) {
        throw new Error("Minimal harus ada 1 akun Master Admin yang aktif.");
      }

      let nextHash = current.passwordHash;
      if (input.password && input.password.length > 0) {
        if (input.password.length < 6) {
          throw new Error("Password baru minimal 6 karakter.");
        }
        nextHash = hashPassword(input.password);
      }

      users[idx] = {
        ...current,
        username: normalizedUsername,
        fullName: input.fullName.trim(),
        role: input.role,
        permissions: cleanPermissions,
        passwordHash: nextHash,
        isActive: input.isActive,
        updatedAt: nowIso,
      };
      return toPublicAdminUser(users[idx]);
    }

    // Create new admin user
    if (users.some((u) => u.username.toLowerCase() === normalizedUsername)) {
      throw new Error(`Username "${normalizedUsername}" sudah digunakan.`);
    }
    if (!input.password || input.password.length < 6) {
      throw new Error("Password user baru minimal 6 karakter.");
    }

    const newUser: AdminUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      username: normalizedUsername,
      fullName: input.fullName.trim(),
      role: input.role,
      permissions: cleanPermissions,
      passwordHash: hashPassword(input.password),
      isActive: input.isActive,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    users.push(newUser);
    return toPublicAdminUser(newUser);
  });
}

export async function deleteAdminUser(
  targetId: string,
  actorId: string
): Promise<void> {
  if (targetId === actorId) {
    throw new Error("Anda tidak dapat menghapus akun Anda sendiri.");
  }

  await mutateDb((db) => {
    const { users } = ensureAdminUsersArray(db);
    const target = users.find((u) => u.id === targetId);
    if (!target) {
      throw new Error("User admin tidak ditemukan.");
    }
    if (
      target.role === "master" &&
      target.isActive &&
      countActiveMasters(users, target.id) === 0
    ) {
      throw new Error("Minimal harus ada 1 akun Master Admin yang aktif.");
    }
    db.adminUsers = users.filter((u) => u.id !== targetId);
  });
}
