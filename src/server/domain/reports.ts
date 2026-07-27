import { prisma } from "@/lib/db";
import {
  startOfMonth,
  endOfMonth,
  startOfYear,
  subMonths,
  format,
  eachMonthOfInterval,
  differenceInCalendarDays,
} from "date-fns";
import { Decimal } from "@prisma/client/runtime/library";

export type ReportPeriod = "this_month" | "last_3_months" | "ytd";

export type ReportAnalytics = {
  period: ReportPeriod;
  zoneId: string | null;
  range: { start: Date; end: Date };
  kpis: {
    billedCents: number;
    collectedCents: number;
    collectionRatePct: number;
    openArCents: number;
    exceptionReadings: number;
  };
  billedVsCollected: { month: string; billed: number; collected: number }[];
  aging: { bucket: string; amount: number }[];
  consumptionByZone: { zone: string; m3: number }[];
  paymentMethods: { method: string; amount: number }[];
};

function toNum(v: Decimal | number | string) {
  return typeof v === "number" ? v : Number(v);
}

function centsToMajor(cents: number) {
  return Number((cents / 100).toFixed(2));
}

export function resolvePeriodRange(period: ReportPeriod, now = new Date()) {
  const end = endOfMonth(now);
  if (period === "this_month") {
    return { start: startOfMonth(now), end };
  }
  if (period === "ytd") {
    return { start: startOfYear(now), end };
  }
  // last_3_months: current month + 2 prior
  return { start: startOfMonth(subMonths(now, 2)), end };
}

export function parseReportPeriod(value: string | undefined | null): ReportPeriod {
  if (value === "this_month" || value === "ytd" || value === "last_3_months") return value;
  return "last_3_months";
}

function monthKey(d: Date) {
  return format(d, "yyyy-MM");
}

function monthLabel(d: Date) {
  return format(d, "MMM yyyy");
}

export async function getReportAnalytics(params: {
  period?: ReportPeriod;
  zoneId?: string | null;
}): Promise<ReportAnalytics> {
  const period = params.period ?? "last_3_months";
  const zoneId = params.zoneId || null;
  const range = resolvePeriodRange(period);
  const now = new Date();

  const accountFilter = zoneId ? { zoneId } : {};

  const [bills, payments, openBills, readings, exceptionReadings, arAccounts] = await Promise.all([
    prisma.bill.findMany({
      where: {
        status: { not: "CANCELLED" },
        issuedAt: { gte: range.start, lte: range.end },
        account: accountFilter,
      },
      select: { totalCents: true, issuedAt: true },
    }),
    prisma.payment.findMany({
      where: {
        status: "POSTED",
        paidAt: { gte: range.start, lte: range.end },
        account: accountFilter,
      },
      select: { amountCents: true, paidAt: true, method: true },
    }),
    prisma.bill.findMany({
      where: {
        status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] },
        account: accountFilter,
      },
      select: { totalCents: true, amountPaidCents: true, dueDate: true },
    }),
    prisma.meterReading.findMany({
      where: {
        status: "APPROVED",
        readingDate: { gte: range.start, lte: range.end },
        meter: {
          connection: {
            account: accountFilter,
          },
        },
      },
      select: {
        consumption: true,
        meter: {
          select: {
            connection: {
              select: {
                account: {
                  select: { zone: { select: { code: true, name: true } } },
                },
              },
            },
          },
        },
      },
    }),
    prisma.meterReading.count({
      where: {
        status: "EXCEPTION",
        readingDate: { gte: range.start, lte: range.end },
        meter: {
          connection: {
            account: accountFilter,
          },
        },
      },
    }),
    prisma.account.aggregate({
      where: { balanceCents: { gt: 0 }, ...accountFilter },
      _sum: { balanceCents: true },
    }),
  ]);

  const months = eachMonthOfInterval({ start: range.start, end: range.end });
  const billedMap = new Map<string, number>();
  const collectedMap = new Map<string, number>();
  for (const m of months) {
    billedMap.set(monthKey(m), 0);
    collectedMap.set(monthKey(m), 0);
  }

  let billedCents = 0;
  for (const b of bills) {
    if (!b.issuedAt) continue;
    billedCents += b.totalCents;
    const key = monthKey(b.issuedAt);
    billedMap.set(key, (billedMap.get(key) ?? 0) + b.totalCents);
  }

  let collectedCents = 0;
  const methodMap = new Map<string, number>();
  for (const p of payments) {
    collectedCents += p.amountCents;
    const key = monthKey(p.paidAt);
    collectedMap.set(key, (collectedMap.get(key) ?? 0) + p.amountCents);
    methodMap.set(p.method, (methodMap.get(p.method) ?? 0) + p.amountCents);
  }

  const billedVsCollected = months.map((m) => {
    const key = monthKey(m);
    return {
      month: monthLabel(m),
      billed: centsToMajor(billedMap.get(key) ?? 0),
      collected: centsToMajor(collectedMap.get(key) ?? 0),
    };
  });

  const agingTotals = {
    "0–30": 0,
    "31–60": 0,
    "61–90": 0,
    "90+": 0,
  };
  for (const bill of openBills) {
    const unpaid = Math.max(0, bill.totalCents - bill.amountPaidCents);
    if (unpaid <= 0) continue;
    const due = bill.dueDate ?? now;
    const days = Math.max(0, differenceInCalendarDays(now, due));
    if (days <= 30) agingTotals["0–30"] += unpaid;
    else if (days <= 60) agingTotals["31–60"] += unpaid;
    else if (days <= 90) agingTotals["61–90"] += unpaid;
    else agingTotals["90+"] += unpaid;
  }

  const aging = Object.entries(agingTotals).map(([bucket, amount]) => ({
    bucket,
    amount: centsToMajor(amount),
  }));

  const zoneMap = new Map<string, number>();
  for (const r of readings) {
    const zone = r.meter.connection.account.zone;
    const label = `${zone.code}`;
    zoneMap.set(label, (zoneMap.get(label) ?? 0) + toNum(r.consumption));
  }
  const consumptionByZone = [...zoneMap.entries()]
    .map(([zone, m3]) => ({ zone, m3: Number(m3.toFixed(3)) }))
    .sort((a, b) => b.m3 - a.m3);

  const paymentMethods = [...methodMap.entries()]
    .map(([method, amount]) => ({
      method: method.replaceAll("_", " "),
      amount: centsToMajor(amount),
    }))
    .sort((a, b) => b.amount - a.amount);

  const collectionRatePct =
    billedCents > 0 ? Number(((collectedCents / billedCents) * 100).toFixed(1)) : 0;

  return {
    period,
    zoneId,
    range,
    kpis: {
      billedCents,
      collectedCents,
      collectionRatePct,
      openArCents: arAccounts._sum.balanceCents ?? 0,
      exceptionReadings,
    },
    billedVsCollected,
    aging,
    consumptionByZone,
    paymentMethods,
  };
}
