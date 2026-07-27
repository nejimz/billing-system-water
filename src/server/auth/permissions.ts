import type { Role } from "@prisma/client";

export type Permission =
  | "users.manage"
  | "users.assign_roles"
  | "audit.view"
  | "zones.manage"
  | "zones.read"
  | "customers.manage"
  | "customers.read"
  | "accounts.manage"
  | "accounts.read"
  | "meters.manage"
  | "meters.read"
  | "meters.replace"
  | "tariffs.manage"
  | "tariffs.read"
  | "readings.enter"
  | "readings.import"
  | "readings.approve"
  | "bills.generate"
  | "bills.issue"
  | "bills.cancel"
  | "bills.print"
  | "adjustments.post"
  | "payments.post"
  | "payments.print"
  | "payments.void"
  | "payments.void_own_same_day"
  | "notes.create"
  | "reports.billing"
  | "reports.collections"
  | "reports.aging"
  | "reports.consumption"
  | "reports.export"
  | "settings.manage"
  | "collections.run"
  | "disconnect.candidates"
  | "disconnect.record";

const ALL: Permission[] = [
  "users.manage",
  "users.assign_roles",
  "audit.view",
  "zones.manage",
  "zones.read",
  "customers.manage",
  "customers.read",
  "accounts.manage",
  "accounts.read",
  "meters.manage",
  "meters.read",
  "meters.replace",
  "tariffs.manage",
  "tariffs.read",
  "readings.enter",
  "readings.import",
  "readings.approve",
  "bills.generate",
  "bills.issue",
  "bills.cancel",
  "bills.print",
  "adjustments.post",
  "payments.post",
  "payments.print",
  "payments.void",
  "payments.void_own_same_day",
  "notes.create",
  "reports.billing",
  "reports.collections",
  "reports.aging",
  "reports.consumption",
  "reports.export",
  "settings.manage",
  "collections.run",
  "disconnect.candidates",
  "disconnect.record",
];

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  ADMIN: ALL,
  BILLING: [
    "audit.view",
    "zones.read",
    "customers.manage",
    "customers.read",
    "accounts.manage",
    "accounts.read",
    "meters.manage",
    "meters.read",
    "meters.replace",
    "tariffs.read",
    "readings.enter",
    "readings.import",
    "readings.approve",
    "bills.generate",
    "bills.issue",
    "bills.cancel",
    "bills.print",
    "adjustments.post",
    "payments.print",
    "payments.void",
    "notes.create",
    "reports.billing",
    "reports.collections",
    "reports.aging",
    "reports.consumption",
    "reports.export",
    "collections.run",
    "disconnect.candidates",
    "disconnect.record",
  ],
  READER: [
    "accounts.read",
    "meters.read",
    "meters.replace",
    "readings.enter",
    "readings.import",
    "reports.consumption",
    "reports.export",
  ],
  CASHIER: [
    "customers.read",
    "accounts.read",
    "meters.read",
    "tariffs.read",
    "bills.print",
    "payments.post",
    "payments.print",
    "payments.void_own_same_day",
    "notes.create",
    "reports.collections",
    "reports.aging",
    "reports.export",
  ],
  VIEWER: [
    "zones.read",
    "customers.read",
    "accounts.read",
    "meters.read",
    "tariffs.read",
    "bills.print",
    "reports.billing",
    "reports.collections",
    "reports.aging",
    "reports.consumption",
    "reports.export",
    "disconnect.candidates",
  ],
  CSR: [
    "zones.read",
    "customers.manage",
    "customers.read",
    "accounts.read",
    "meters.read",
    "tariffs.read",
    "bills.print",
    "notes.create",
    "reports.billing",
    "reports.collections",
    "reports.aging",
    "reports.consumption",
    "reports.export",
    "disconnect.candidates",
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function permissionsFor(role: Role): Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}
