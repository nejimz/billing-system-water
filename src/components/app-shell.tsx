import Link from "next/link";
import { auth, signOut } from "@/auth";
import { hasPermission, type Permission } from "@/server/auth/permissions";
import type { Role } from "@prisma/client";
import { Button } from "./ui/button";
import { ThemeToggle } from "./theme-toggle";

const NAV: { href: string; label: string; anyOf?: Permission[] }[] = [
  { href: "/app", label: "Dashboard" },
  { href: "/app/customers", label: "Customers", anyOf: ["customers.read"] },
  { href: "/app/accounts", label: "Accounts", anyOf: ["accounts.read"] },
  { href: "/app/meters", label: "Meters", anyOf: ["meters.read"] },
  { href: "/app/readings", label: "Readings", anyOf: ["readings.enter", "readings.approve"] },
  { href: "/app/tariffs", label: "Tariffs", anyOf: ["tariffs.read"] },
  { href: "/app/billing", label: "Billing", anyOf: ["bills.generate", "bills.issue"] },
  { href: "/app/payments", label: "Payments", anyOf: ["payments.post", "payments.void"] },
  {
    href: "/app/reports",
    label: "Reports",
    anyOf: ["reports.billing", "reports.collections", "reports.aging"],
  },
  { href: "/app/audit", label: "Audit", anyOf: ["audit.view"] },
  { href: "/app/users", label: "Users", anyOf: ["users.manage"] },
  { href: "/app/settings", label: "Settings", anyOf: ["settings.manage"] },
];

export async function AppShell({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const role = session?.user?.role as Role | undefined;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex min-h-screen">
        <aside className="w-60 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-4 py-5 dark:border-slate-800">
            <div className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Water Billing
            </div>
            <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">Single-org MVP</div>
          </div>
          <nav className="flex flex-col gap-1 p-3">
            {NAV.filter(
              (item) =>
                !item.anyOf ||
                (role && item.anyOf.some((p) => hasPermission(role, p))) ||
                item.href === "/app",
            ).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-teal-50 hover:text-teal-900 dark:text-slate-300 dark:hover:bg-teal-950 dark:hover:text-teal-200"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-sm text-slate-600 dark:text-slate-300">
              {session?.user?.name}{" "}
              <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium dark:bg-slate-800 dark:text-slate-200">
                {role}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/login" });
                }}
              >
                <Button type="submit" variant="outline" size="sm">
                  Sign out
                </Button>
              </form>
            </div>
          </header>
          <main className="flex-1 p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
