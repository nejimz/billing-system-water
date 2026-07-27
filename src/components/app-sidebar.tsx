"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Wallet,
  Gauge,
  ClipboardList,
  Tags,
  FileText,
  Banknote,
  BarChart3,
  ScrollText,
  UserCog,
  Settings,
  CircleAlert,
  PanelLeft,
  PanelLeftClose,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavIcon, SidebarNavGroup } from "./nav-config";
import { Button } from "./ui/button";

const STORAGE_KEY = "wbs-sidebar-collapsed";

const ICONS: Record<NavIcon, LucideIcon> = {
  layoutDashboard: LayoutDashboard,
  users: Users,
  wallet: Wallet,
  gauge: Gauge,
  clipboardList: ClipboardList,
  tags: Tags,
  fileText: FileText,
  banknote: Banknote,
  barChart3: BarChart3,
  scrollText: ScrollText,
  userCog: UserCog,
  settings: Settings,
  circleAlert: CircleAlert,
};

function isActive(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar({ groups }: { groups: SidebarNavGroup[] }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "1") setCollapsed(true);
  }, []);

  function toggle() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      return next;
    });
  }

  const mainGroups = groups.filter((g) => !g.pinBottom && g.items.length > 0);
  const bottomGroups = groups.filter((g) => g.pinBottom && g.items.length > 0);

  return (
    <aside
      className={cn(
        "flex shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 dark:border-slate-800 dark:bg-slate-900",
        collapsed ? "w-16" : "w-60",
      )}
    >
      <div
        className={cn(
          "flex items-center border-b border-slate-200 dark:border-slate-800",
          collapsed ? "flex-col gap-2 px-2 py-3" : "justify-between gap-2 px-3 py-3",
        )}
      >
        {!collapsed ? (
          <div className="min-w-0 px-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Water Billing
            </div>
            <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
              Single-org MVP
            </div>
          </div>
        ) : (
          <div className="text-[10px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-400">
            WB
          </div>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-8 shrink-0 px-0"
          onClick={toggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </Button>
      </div>

      <nav className="flex flex-1 flex-col gap-4 overflow-y-auto p-2">
        <div className="flex flex-col gap-4">
          {mainGroups.map((group) => (
            <NavGroupBlock
              key={group.id}
              group={group}
              collapsed={collapsed}
              pathname={pathname}
            />
          ))}
        </div>

        {bottomGroups.length > 0 ? (
          <div className="mt-auto flex flex-col gap-4 border-t border-slate-200 pt-3 dark:border-slate-800">
            {bottomGroups.map((group) => (
              <NavGroupBlock
                key={group.id}
                group={group}
                collapsed={collapsed}
                pathname={pathname}
              />
            ))}
          </div>
        ) : null}
      </nav>
    </aside>
  );
}

function NavGroupBlock({
  group,
  collapsed,
  pathname,
}: {
  group: SidebarNavGroup;
  collapsed: boolean;
  pathname: string;
}) {
  return (
    <div className="space-y-1">
      {!collapsed ? (
        <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {group.label}
        </div>
      ) : null}
      <div className="flex flex-col gap-0.5">
        {group.items.map((item) => {
          const Icon = ICONS[item.icon];
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={cn(
                "flex items-center rounded-md text-sm transition-colors",
                collapsed ? "justify-center px-0 py-2" : "gap-2.5 px-2.5 py-2",
                active
                  ? "bg-teal-50 font-medium text-teal-900 dark:bg-teal-950 dark:text-teal-200"
                  : "text-slate-700 hover:bg-teal-50 hover:text-teal-900 dark:text-slate-300 dark:hover:bg-teal-950 dark:hover:text-teal-200",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
