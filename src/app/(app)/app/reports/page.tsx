import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { formatMoney, formatM3 } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { auth } from "@/auth";
import type { Role } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getReportAnalytics, parseReportPeriod } from "@/server/domain/reports";
import { eodRowsToCsv, getEodCollections } from "@/server/domain/eod";
import { ReportsFilters } from "@/components/reports/reports-filters";
import { KpiCards } from "@/components/reports/kpi-cards";
import { BilledCollectedChart } from "@/components/reports/billed-collected-chart";
import { AgingChart } from "@/components/reports/aging-chart";
import { ConsumptionZoneChart } from "@/components/reports/consumption-zone-chart";
import { PaymentMethodsChart } from "@/components/reports/payment-methods-chart";

function parseLocalDate(value?: string): Date {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date();
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; zone?: string; eodDate?: string }>;
}) {
  const params = await searchParams;
  const period = parseReportPeriod(params.period);
  const zoneId = params.zone || "";
  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const userId = session?.user?.id;
  const eodDate = parseLocalDate(params.eodDate);
  const eodDateValue = formatLocalDate(eodDate);
  const cashierOnly = role === "CASHIER";

  const [currency, analytics, zones, bills, payments, missing, accounts, eodRows] =
    await Promise.all([
      getOrgCurrency(),
      getReportAnalytics({ period, zoneId: zoneId || null }),
      prisma.zone.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
      prisma.bill.findMany({
        where: {
          status: { not: "CANCELLED" },
          issuedAt: { not: null },
          ...(zoneId ? { account: { zoneId } } : {}),
        },
        include: { account: true },
        orderBy: { issuedAt: "desc" },
        take: 50,
      }),
      prisma.payment.findMany({
        where: {
          status: "POSTED",
          ...(zoneId ? { account: { zoneId } } : {}),
        },
        include: { cashier: true, account: true },
        orderBy: { paidAt: "desc" },
        take: 50,
      }),
      prisma.account.findMany({
        where: {
          status: "ACTIVE",
          ...(zoneId ? { zoneId } : {}),
          connections: {
            some: {
              meters: {
                some: {
                  status: "ACTIVE",
                  readings: { none: { status: "APPROVED" } },
                },
              },
            },
          },
        },
        include: { customer: true },
        take: 50,
      }),
      prisma.account.findMany({
        where: { balanceCents: { gt: 0 }, ...(zoneId ? { zoneId } : {}) },
        include: { customer: true },
        orderBy: { balanceCents: "desc" },
        take: 50,
      }),
      getEodCollections({
        date: eodDate,
        cashierId: cashierOnly ? userId : null,
      }),
    ]);

  const csvBilling = [
    "invoiceNo,accountNo,status,totalCents,paidCents",
    ...bills.map(
      (b) =>
        `${b.invoiceNo},${b.account.accountNo},${b.status},${b.totalCents},${b.amountPaidCents}`,
    ),
  ].join("\n");

  const csvEod = eodRowsToCsv(eodRows);
  const eodTotal = eodRows.reduce((s, r) => s + r.totalCents, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reports</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Analytics, billing register, collections, aging, missing readings
        </p>
      </div>

      <Suspense fallback={<div className="h-20 rounded-xl border bg-white dark:bg-slate-900" />}>
        <ReportsFilters
          period={period}
          zoneId={zoneId}
          zones={zones}
          eodDate={eodDateValue}
        />
      </Suspense>

      <Card>
        <CardHeader>
          <CardTitle>End-of-day collections</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-slate-500">
            {eodDateValue}
            {cashierOnly ? " · your payments only" : ""} · Total{" "}
            <span className="font-medium text-slate-800 dark:text-slate-100">
              {formatMoney(eodTotal, currency)}
            </span>
          </p>
          <a
            className="inline-block text-sm text-teal-700 underline dark:text-teal-400"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvEod)}`}
            download={`eod-${eodDateValue}.csv`}
          >
            Export EOD CSV
          </a>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Terminal</th>
                <th>Cashier</th>
                <th>Method</th>
                <th>Count</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {eodRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-3 text-slate-500">
                    No posted payments for this date
                  </td>
                </tr>
              ) : (
                eodRows.map((r) => (
                  <tr
                    key={`${r.terminalId}-${r.cashierId}-${r.method}`}
                    className="border-b border-slate-100 dark:border-slate-800"
                  >
                    <td className="py-2">
                      {r.terminalCode} · {r.terminalName}
                    </td>
                    <td>{r.cashierName}</td>
                    <td>{r.method}</td>
                    <td>{r.count}</td>
                    <td>{formatMoney(r.totalCents, currency)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <KpiCards
        billedCents={analytics.kpis.billedCents}
        collectedCents={analytics.kpis.collectedCents}
        collectionRatePct={analytics.kpis.collectionRatePct}
        openArCents={analytics.kpis.openArCents}
        exceptionReadings={analytics.kpis.exceptionReadings}
        currency={currency}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <BilledCollectedChart data={analytics.billedVsCollected} currency={currency} />
        <AgingChart data={analytics.aging} currency={currency} />
        <ConsumptionZoneChart data={analytics.consumptionByZone} />
        <PaymentMethodsChart data={analytics.paymentMethods} currency={currency} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Billing register</CardTitle>
        </CardHeader>
        <CardContent>
          <a
            className="mb-3 inline-block text-sm text-teal-700 underline dark:text-teal-400"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvBilling)}`}
            download="billing-register.csv"
          >
            Export CSV
          </a>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Invoice</th>
                <th>Account</th>
                <th>Status</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-2">{b.invoiceNo}</td>
                  <td>{b.account.accountNo}</td>
                  <td>{b.status}</td>
                  <td>{formatMoney(b.totalCents, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Collections</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Receipt</th>
                <th>Account</th>
                <th>Cashier</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-2">{p.receiptNo}</td>
                  <td>{p.account.accountNo}</td>
                  <td>{p.cashier?.name ?? "—"}</td>
                  <td>{formatMoney(p.amountCents, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Aging (positive balances)</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {accounts.map((a) => (
              <div key={a.id} className="flex justify-between border-b py-2 dark:border-slate-800">
                <span>
                  {a.accountNo} — {a.customer.name}
                </span>
                <span>{formatMoney(a.balanceCents, currency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Accounts with no approved readings</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {missing.length === 0 ? (
              <div className="text-slate-500 dark:text-slate-400">None in sample filter</div>
            ) : (
              missing.map((a) => (
                <div key={a.id} className="border-b py-2 dark:border-slate-800">
                  {a.accountNo} — {a.customer.name}
                </div>
              ))
            )}
            <p className="mt-2 text-xs text-slate-400">
              Tip: consumption reports use {formatM3(0)} baseline in bill lines.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
