import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatMoney, formatM3 } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { auth } from "@/auth";
import type { Role } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getReportAnalytics, parseReportPeriod } from "@/server/domain/reports";
import { eodRowsToCsv, getEodCollections } from "@/server/domain/eod";
import { ReportsFilters } from "@/components/reports/reports-filters";
import { KpiCards } from "@/components/reports/kpi-cards";
import { BilledCollectedChart } from "@/components/reports/billed-collected-chart";
import { AgingChart } from "@/components/reports/aging-chart";
import { ConsumptionZoneChart } from "@/components/reports/consumption-zone-chart";
import { PaymentMethodsChart } from "@/components/reports/payment-methods-chart";

const PAGE_SIZE = 20;
const EXPORT_CAP = 500;
const SIDE_LIST_CAP = 20;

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

function billStatusVariant(status: string) {
  if (status === "PAID") return "success" as const;
  if (status === "CANCELLED") return "danger" as const;
  if (status === "DRAFT") return "muted" as const;
  return "warn" as const;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string;
    zone?: string;
    eodDate?: string;
    bpage?: string;
    ppage?: string;
  }>;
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

  const billWhere = {
    status: { not: "CANCELLED" as const },
    issuedAt: { not: null },
    ...(zoneId ? { account: { zoneId } } : {}),
  };
  const paymentWhere = {
    status: "POSTED" as const,
    ...(zoneId ? { account: { zoneId } } : {}),
  };

  const [currency, analytics, zones, billTotal, paymentTotal, eodRows] = await Promise.all([
    getOrgCurrency(),
    getReportAnalytics({ period, zoneId: zoneId || null }),
    prisma.zone.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    prisma.bill.count({ where: billWhere }),
    prisma.payment.count({ where: paymentWhere }),
    getEodCollections({
      date: eodDate,
      cashierId: cashierOnly ? userId : null,
    }),
  ]);

  const billPages = Math.max(1, Math.ceil(billTotal / PAGE_SIZE));
  const bpage = Math.min(Math.max(1, Number(params.bpage) || 1), billPages);
  const bskip = (bpage - 1) * PAGE_SIZE;

  const paymentPages = Math.max(1, Math.ceil(paymentTotal / PAGE_SIZE));
  const ppage = Math.min(Math.max(1, Number(params.ppage) || 1), paymentPages);
  const pskip = (ppage - 1) * PAGE_SIZE;

  const [bills, billsExport, payments, paymentsExport, missing, accounts] = await Promise.all([
    prisma.bill.findMany({
      where: billWhere,
      include: { account: true },
      orderBy: { issuedAt: "desc" },
      skip: bskip,
      take: PAGE_SIZE,
    }),
    prisma.bill.findMany({
      where: billWhere,
      include: { account: true },
      orderBy: { issuedAt: "desc" },
      take: EXPORT_CAP,
    }),
    prisma.payment.findMany({
      where: paymentWhere,
      include: { cashier: true, account: true },
      orderBy: { paidAt: "desc" },
      skip: pskip,
      take: PAGE_SIZE,
    }),
    prisma.payment.findMany({
      where: paymentWhere,
      include: { cashier: true, account: true },
      orderBy: { paidAt: "desc" },
      take: EXPORT_CAP,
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
      take: SIDE_LIST_CAP,
    }),
    prisma.account.findMany({
      where: { balanceCents: { gt: 0 }, ...(zoneId ? { zoneId } : {}) },
      include: { customer: true },
      orderBy: { balanceCents: "desc" },
      take: SIDE_LIST_CAP,
    }),
  ]);

  const csvBilling = [
    "invoiceNo,accountNo,status,totalCents,paidCents",
    ...billsExport.map(
      (b) =>
        `${b.invoiceNo},${b.account.accountNo},${b.status},${b.totalCents},${b.amountPaidCents}`,
    ),
  ].join("\n");

  const csvPayments = [
    "receiptNo,accountNo,cashier,amountCents,paidAt",
    ...paymentsExport.map(
      (p) =>
        `${p.receiptNo},${p.account.accountNo},${JSON.stringify(p.cashier?.name ?? "")},${p.amountCents},${p.paidAt.toISOString()}`,
    ),
  ].join("\n");

  const csvEod = eodRowsToCsv(eodRows);
  const eodTotal = eodRows.reduce((s, r) => s + r.totalCents, 0);

  function hrefFor(overrides: Record<string, string | number | undefined>) {
    const sp = new URLSearchParams();
    if (params.period) sp.set("period", params.period);
    if (zoneId) sp.set("zone", zoneId);
    if (params.eodDate) sp.set("eodDate", params.eodDate);
    if (bpage > 1) sp.set("bpage", String(bpage));
    if (ppage > 1) sp.set("ppage", String(ppage));
    for (const [k, v] of Object.entries(overrides)) {
      if (v === undefined || v === "" || v === 1) sp.delete(k);
      else sp.set(k, String(v));
    }
    const qs = sp.toString();
    return qs ? `/app/reports?${qs}` : "/app/reports";
  }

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
          <p className="text-sm text-slate-500 dark:text-slate-400">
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
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Terminal</th>
                  <th className="pr-3">Cashier</th>
                  <th className="pr-3">Method</th>
                  <th className="pr-3 text-right">Count</th>
                  <th className="text-right">Total</th>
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
                      <td className="py-2.5 pr-3">
                        {r.terminalCode} · {r.terminalName}
                      </td>
                      <td className="pr-3">{r.cashierName}</td>
                      <td className="pr-3">{r.method}</td>
                      <td className="pr-3 text-right tabular-nums">{r.count}</td>
                      <td className="text-right tabular-nums">
                        {formatMoney(r.totalCents, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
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
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>
            Billing register
            <span className="ml-2 text-sm font-normal text-slate-500">({billTotal})</span>
          </CardTitle>
          <a
            className="text-sm text-teal-700 underline dark:text-teal-400"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvBilling)}`}
            download="billing-register.csv"
          >
            Export CSV{billTotal > EXPORT_CAP ? ` (first ${EXPORT_CAP})` : ""}
          </a>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Invoice</th>
                  <th className="pr-3">Account</th>
                  <th className="pr-3">Status</th>
                  <th className="pr-3 text-right">Total</th>
                  <th className="text-right">Paid</th>
                </tr>
              </thead>
              <tbody>
                {bills.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-slate-500">
                      No issued bills for this filter
                    </td>
                  </tr>
                ) : (
                  bills.map((b) => (
                    <tr
                      key={b.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3 font-medium">{b.invoiceNo}</td>
                      <td className="pr-3">
                        <Link
                          href={`/app/accounts/${b.account.id}`}
                          className="text-teal-800 hover:underline dark:text-teal-400"
                        >
                          {b.account.accountNo}
                        </Link>
                      </td>
                      <td className="pr-3">
                        <Badge variant={billStatusVariant(b.status)}>{b.status}</Badge>
                      </td>
                      <td className="pr-3 text-right tabular-nums">
                        {formatMoney(b.totalCents, currency)}
                      </td>
                      <td className="text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {formatMoney(b.amountPaidCents, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
            <p className="text-slate-500 dark:text-slate-400">
              Page {bpage} of {billPages}
              {billTotal > 0 ? (
                <span>
                  {" "}
                  · showing {bskip + 1}–{Math.min(bskip + PAGE_SIZE, billTotal)} of {billTotal}
                </span>
              ) : null}
            </p>
            <div className="flex gap-2">
              {bpage > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={hrefFor({ bpage: bpage - 1 })}>Previous</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Previous
                </Button>
              )}
              {bpage < billPages ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={hrefFor({ bpage: bpage + 1 })}>Next</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Next
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>
            Collections
            <span className="ml-2 text-sm font-normal text-slate-500">({paymentTotal})</span>
          </CardTitle>
          <a
            className="text-sm text-teal-700 underline dark:text-teal-400"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvPayments)}`}
            download="collections.csv"
          >
            Export CSV{paymentTotal > EXPORT_CAP ? ` (first ${EXPORT_CAP})` : ""}
          </a>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Receipt</th>
                  <th className="pr-3">Account</th>
                  <th className="pr-3">Cashier</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-slate-500">
                      No posted payments for this filter
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr
                      key={p.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3 font-medium">{p.receiptNo}</td>
                      <td className="pr-3">
                        <Link
                          href={`/app/accounts/${p.account.id}`}
                          className="text-teal-800 hover:underline dark:text-teal-400"
                        >
                          {p.account.accountNo}
                        </Link>
                      </td>
                      <td className="pr-3 text-slate-600 dark:text-slate-300">
                        {p.cashier?.name ?? "—"}
                      </td>
                      <td className="text-right tabular-nums">
                        {formatMoney(p.amountCents, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
            <p className="text-slate-500 dark:text-slate-400">
              Page {ppage} of {paymentPages}
              {paymentTotal > 0 ? (
                <span>
                  {" "}
                  · showing {pskip + 1}–{Math.min(pskip + PAGE_SIZE, paymentTotal)} of{" "}
                  {paymentTotal}
                </span>
              ) : null}
            </p>
            <div className="flex gap-2">
              {ppage > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={hrefFor({ ppage: ppage - 1 })}>Previous</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Previous
                </Button>
              )}
              {ppage < paymentPages ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={hrefFor({ ppage: ppage + 1 })}>Next</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Next
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Aging (positive balances)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {accounts.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">No positive balances</p>
            ) : (
              <>
                {accounts.map((a) => (
                  <div
                    key={a.id}
                    className="flex justify-between gap-3 border-b border-slate-100 py-2 dark:border-slate-800"
                  >
                    <Link
                      href={`/app/accounts/${a.id}`}
                      className="text-teal-800 hover:underline dark:text-teal-400"
                    >
                      {a.accountNo}
                      <span className="text-slate-500"> — {a.customer.name}</span>
                    </Link>
                    <span className="tabular-nums font-medium text-amber-800 dark:text-amber-300">
                      {formatMoney(a.balanceCents, currency)}
                    </span>
                  </div>
                ))}
                <p className="pt-2 text-xs text-slate-400">
                  Showing top {accounts.length} by balance
                </p>
              </>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Accounts with no approved readings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {missing.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">None in current filter</p>
            ) : (
              <>
                {missing.map((a) => (
                  <div
                    key={a.id}
                    className="border-b border-slate-100 py-2 dark:border-slate-800"
                  >
                    <Link
                      href={`/app/accounts/${a.id}`}
                      className="text-teal-800 hover:underline dark:text-teal-400"
                    >
                      {a.accountNo}
                      <span className="text-slate-500"> — {a.customer.name}</span>
                    </Link>
                  </div>
                ))}
                <p className="pt-2 text-xs text-slate-400">
                  Showing up to {SIDE_LIST_CAP} · consumption baseline {formatM3(0)}
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
