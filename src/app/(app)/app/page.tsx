import Link from "next/link";
import { endOfDay, startOfDay } from "date-fns";
import { prisma } from "@/lib/db";
import { formatMoney, cn } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import type { Role } from "@prisma/client";
import {
  listDisconnectCandidates,
  listSuspendedAccounts,
} from "@/server/domain/collections";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function formatLocalDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatLocalDateTime(date: Date) {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${formatLocalDate(date)} ${hh}:${mm}`;
}

function firstName(name?: string | null) {
  if (!name) return null;
  return name.trim().split(/\s+/)[0] || null;
}

export default async function DashboardPage() {
  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const userId = session?.user?.id;
  const cashierOnly = role === "CASHIER";
  const canViewAudit = role ? hasPermission(role, "audit.view") : false;

  const today = new Date();
  const dayStart = startOfDay(today);
  const dayEnd = endOfDay(today);

  const [
    currency,
    accounts,
    openBills,
    balanceAgg,
    exceptionReadings,
    overdueBills,
    draftBills,
    candidates,
    suspended,
    todayPayments,
    recentAudit,
  ] = await Promise.all([
    getOrgCurrency(),
    prisma.account.count({ where: { status: "ACTIVE" } }),
    prisma.bill.count({ where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } } }),
    prisma.account.aggregate({ _sum: { balanceCents: true } }),
    prisma.meterReading.count({ where: { status: "EXCEPTION" } }),
    prisma.bill.count({ where: { status: "OVERDUE" } }),
    prisma.bill.count({ where: { status: "DRAFT" } }),
    listDisconnectCandidates(),
    listSuspendedAccounts(),
    prisma.payment.findMany({
      where: {
        status: "POSTED",
        paidAt: { gte: dayStart, lte: dayEnd },
        ...(cashierOnly && userId ? { cashierId: userId } : {}),
      },
      select: { amountCents: true, method: true },
    }),
    canViewAudit
      ? prisma.auditLog.findMany({
          include: { user: true },
          orderBy: { createdAt: "desc" },
          take: 8,
        })
      : Promise.resolve([]),
  ]);

  const arBalance = balanceAgg._sum.balanceCents ?? 0;
  const todayCount = todayPayments.length;
  const todayTotal = todayPayments.reduce((s, p) => s + p.amountCents, 0);
  const byMethod = new Map<string, { count: number; totalCents: number }>();
  for (const p of todayPayments) {
    const row = byMethod.get(p.method) ?? { count: 0, totalCents: 0 };
    row.count += 1;
    row.totalCents += p.amountCents;
    byMethod.set(p.method, row);
  }
  const methodRows = [...byMethod.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  const greeting = firstName(session?.user?.name);

  const kpis = [
    {
      label: "Active accounts",
      value: String(accounts),
      href: "/app/accounts",
    },
    {
      label: "Open bills",
      value: String(openBills),
      href: "/app/billing",
    },
    {
      label: "Outstanding balances",
      value: formatMoney(arBalance, currency),
      href: "/app/reports",
      emphasize: arBalance > 0,
    },
    {
      label: "Exception readings",
      value: String(exceptionReadings),
      href: "/app/readings?status=EXCEPTION",
      emphasize: exceptionReadings > 0,
    },
  ];

  const attention = [
    {
      label: "Overdue bills",
      count: overdueBills,
      href: "/app/billing?status=OVERDUE",
    },
    {
      label: "Disconnect candidates",
      count: candidates.length,
      href: "/app/collections",
    },
    {
      label: "Draft bills",
      count: draftBills,
      href: "/app/billing?status=DRAFT",
    },
    {
      label: "Suspended accounts",
      count: suspended.length,
      href: "/app/collections",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Operations snapshot · {formatLocalDate(today)}
          {greeting ? ` · Hi, ${greeting}` : ""}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {kpis.map((c) => (
          <Link key={c.label} href={c.href} className="group block">
            <Card className="transition-colors group-hover:border-teal-300 dark:group-hover:border-teal-700">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  {c.label}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  className={cn(
                    "text-2xl font-semibold tabular-nums",
                    c.emphasize && "text-amber-800 dark:text-amber-300",
                  )}
                >
                  {c.value}
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Needs attention</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
          {attention.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="flex items-center justify-between gap-3 py-3 text-sm transition-colors hover:text-teal-800 dark:hover:text-teal-400"
            >
              <span>{item.label}</span>
              <span
                className={cn(
                  "tabular-nums font-semibold",
                  item.count > 0
                    ? "text-amber-800 dark:text-amber-300"
                    : "text-slate-500",
                )}
              >
                {item.count}
              </span>
            </Link>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Today’s collections</CardTitle>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {cashierOnly ? "Your posted payments today" : "Posted payments today"}
              </p>
            </div>
            <Link
              href="/app/payments"
              className="text-sm text-teal-700 underline dark:text-teal-400"
            >
              Open payment desk
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-6">
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Total</div>
                <div className="text-xl font-semibold tabular-nums">
                  {formatMoney(todayTotal, currency)}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Payments</div>
                <div className="text-xl font-semibold tabular-nums">{todayCount}</div>
              </div>
            </div>
            {methodRows.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No payments posted today</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Method</th>
                    <th className="pr-3 text-right">Count</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {methodRows.map(([method, row]) => (
                    <tr
                      key={method}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-2 pr-3">{method}</td>
                      <td className="pr-3 text-right tabular-nums">{row.count}</td>
                      <td className="text-right tabular-nums">
                        {formatMoney(row.totalCents, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {canViewAudit ? (
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle>Recent activity</CardTitle>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Latest audit events
                </p>
              </div>
              <Link
                href="/app/audit"
                className="text-sm text-teal-700 underline dark:text-teal-400"
              >
                Full audit log
              </Link>
            </CardHeader>
            <CardContent>
              {recentAudit.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No recent events</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentAudit.map((log) => (
                    <li key={log.id} className="flex flex-col gap-0.5 py-2.5 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                      <div className="min-w-0">
                        <div className="font-medium">{log.action}</div>
                        <div className="truncate text-xs text-slate-500">
                          {log.user?.name ?? log.user?.email ?? "System"}
                        </div>
                      </div>
                      <div className="shrink-0 tabular-nums text-xs text-slate-500">
                        {formatLocalDateTime(log.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Quick links</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <Link href="/app/payments" className="text-teal-700 underline dark:text-teal-400">
                Payment desk
              </Link>
              <Link href="/app/accounts" className="text-teal-700 underline dark:text-teal-400">
                Accounts
              </Link>
              <Link href="/app/readings" className="text-teal-700 underline dark:text-teal-400">
                Readings
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
