import type { Permission } from "@/server/auth/permissions";

export type NavIcon =
  | "layoutDashboard"
  | "users"
  | "wallet"
  | "gauge"
  | "clipboardList"
  | "tags"
  | "fileText"
  | "banknote"
  | "barChart3"
  | "scrollText"
  | "userCog"
  | "settings"
  | "circleAlert";

export type NavItemConfig = {
  href: string;
  label: string;
  icon: NavIcon;
  anyOf?: Permission[];
};

export type NavGroupConfig = {
  id: string;
  label: string;
  pinBottom?: boolean;
  items: NavItemConfig[];
};

export const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: "overview",
    label: "Overview",
    items: [{ href: "/app", label: "Dashboard", icon: "layoutDashboard" }],
  },
  {
    id: "customers-meters",
    label: "Customers & meters",
    items: [
      { href: "/app/customers", label: "Customers", icon: "users", anyOf: ["customers.read"] },
      { href: "/app/accounts", label: "Accounts", icon: "wallet", anyOf: ["accounts.read"] },
      { href: "/app/meters", label: "Meters", icon: "gauge", anyOf: ["meters.read"] },
      {
        href: "/app/readings",
        label: "Readings",
        icon: "clipboardList",
        anyOf: ["readings.enter", "readings.approve"],
      },
    ],
  },
  {
    id: "billing-money",
    label: "Billing & money",
    items: [
      { href: "/app/tariffs", label: "Tariffs", icon: "tags", anyOf: ["tariffs.read"] },
      {
        href: "/app/billing",
        label: "Billing",
        icon: "fileText",
        anyOf: ["bills.generate", "bills.issue"],
      },
      {
        href: "/app/payments",
        label: "Payments",
        icon: "banknote",
        anyOf: ["payments.post", "payments.void"],
      },
      {
        href: "/app/collections",
        label: "Collections",
        icon: "circleAlert",
        anyOf: ["collections.run", "disconnect.candidates", "disconnect.record"],
      },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    items: [
      {
        href: "/app/reports",
        label: "Reports",
        icon: "barChart3",
        anyOf: ["reports.billing", "reports.collections", "reports.aging"],
      },
      { href: "/app/audit", label: "Audit", icon: "scrollText", anyOf: ["audit.view"] },
    ],
  },
  {
    id: "admin",
    label: "Admin area",
    pinBottom: true,
    items: [
      { href: "/app/users", label: "Users", icon: "userCog", anyOf: ["users.manage"] },
      { href: "/app/settings", label: "Settings", icon: "settings", anyOf: ["settings.manage"] },
    ],
  },
];

export type SidebarNavItem = {
  href: string;
  label: string;
  icon: NavIcon;
};

export type SidebarNavGroup = {
  id: string;
  label: string;
  pinBottom?: boolean;
  items: SidebarNavItem[];
};
