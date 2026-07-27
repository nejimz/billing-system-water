import { prisma } from "@/lib/db";
import { addDays } from "date-fns";
import { calculateBill } from "./tariff-engine";
import { writeAudit } from "@/server/auth/audit";
import { Decimal } from "@prisma/client/runtime/library";

function toNum(v: Decimal | number | string) {
  return typeof v === "number" ? v : Number(v);
}

async function nextInvoiceNo() {
  const settings = await prisma.orgSettings.findFirst();
  if (!settings) throw new Error("Org settings missing");
  const seq = settings.nextInvoiceSeq;
  await prisma.orgSettings.update({
    where: { id: settings.id },
    data: { nextInvoiceSeq: seq + 1 },
  });
  return `${settings.invoicePrefix}-${String(seq).padStart(6, "0")}`;
}

export async function generateDraftBills(params: {
  periodStart: Date;
  periodEnd: Date;
  zoneId?: string;
  accountIds?: string[];
  userId: string;
}) {
  const settings = await prisma.orgSettings.findFirst();
  if (!settings) throw new Error("Org settings missing");

  const accounts = await prisma.account.findMany({
    where: {
      status: "ACTIVE",
      ...(params.zoneId ? { zoneId: params.zoneId } : {}),
      ...(params.accountIds?.length ? { id: { in: params.accountIds } } : {}),
    },
    include: {
      tariffPlan: {
        include: {
          versions: {
            where: { active: true },
            orderBy: { effectiveFrom: "desc" },
            take: 1,
            include: { tiers: { orderBy: { sortOrder: "asc" } } },
          },
        },
      },
      connections: {
        include: {
          meters: {
            where: { status: "ACTIVE" },
            include: {
              readings: {
                where: {
                  status: "APPROVED",
                  readingDate: {
                    gte: params.periodStart,
                    lte: params.periodEnd,
                  },
                },
                orderBy: { readingDate: "desc" },
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  const created = [];
  const exceptions: { accountNo: string; reason: string }[] = [];

  for (const account of accounts) {
    const existing = await prisma.bill.findFirst({
      where: {
        accountId: account.id,
        periodStart: params.periodStart,
        periodEnd: params.periodEnd,
        status: { not: "CANCELLED" },
      },
    });
    if (existing) {
      exceptions.push({ accountNo: account.accountNo, reason: "Bill already exists for period" });
      continue;
    }

    const meter = account.connections.flatMap((c) => c.meters)[0];
    const reading = meter?.readings[0];
    if (!reading) {
      exceptions.push({ accountNo: account.accountNo, reason: "Missing approved reading" });
      continue;
    }

    const version = account.tariffPlan?.versions[0];
    if (!version) {
      exceptions.push({ accountNo: account.accountNo, reason: "No active tariff" });
      continue;
    }

    // For draft, current charges only; arrears shown at issue from balance
    const calc = calculateBill({
      consumptionM3: toNum(reading.consumption),
      fixedChargeCents: version.fixedChargeCents,
      tiers: version.tiers.map((t) => ({
        fromM3: toNum(t.fromM3),
        toM3: t.toM3 === null ? null : toNum(t.toM3),
        rateCentsPerM3: t.rateCentsPerM3,
      })),
      taxRateBps: settings.taxRateBps,
      previousBalanceCents: 0,
    });

    const bill = await prisma.bill.create({
      data: {
        accountId: account.id,
        readingId: reading.id,
        periodStart: params.periodStart,
        periodEnd: params.periodEnd,
        status: "DRAFT",
        consumptionM3: reading.consumption,
        subtotalCents: calc.subtotalCents,
        taxCents: calc.taxCents,
        totalCents: calc.currentChargesCents,
        lineItems: {
          create: calc.lines
            .filter((l) => l.code !== "ARREARS" && l.code !== "CREDIT")
            .map((l, i) => ({
              code: l.code,
              description: l.description,
              quantity: l.quantity,
              unitCents: l.unitCents,
              amountCents: l.amountCents,
              sortOrder: i,
            })),
        },
      },
    });
    created.push(bill);
  }

  await writeAudit({
    userId: params.userId,
    action: "bills.generate_drafts",
    entityType: "Bill",
    metadata: { created: created.length, exceptions },
  });

  return { created, exceptions };
}

export async function issueBill(billId: string, userId: string) {
  const settings = await prisma.orgSettings.findFirst();
  if (!settings) throw new Error("Org settings missing");

  const bill = await prisma.bill.findUniqueOrThrow({
    where: { id: billId },
    include: { account: true, lineItems: true },
  });
  if (bill.status !== "DRAFT") throw new Error("Only draft bills can be issued");

  const arrears = Math.max(0, bill.account.balanceCents);
  const invoiceNo = await nextInvoiceNo();
  const dueDate = addDays(new Date(), settings.dueDays);
  const totalDue = bill.totalCents + arrears;

  const updated = await prisma.$transaction(async (tx) => {
    if (arrears > 0) {
      await tx.billLineItem.create({
        data: {
          billId: bill.id,
          code: "ARREARS",
          description: "Previous balance / arrears",
          amountCents: arrears,
          sortOrder: 100,
        },
      });
    }

    const issued = await tx.bill.update({
      where: { id: bill.id },
      data: {
        status: "ISSUED",
        invoiceNo,
        issuedAt: new Date(),
        dueDate,
        totalCents: totalDue,
      },
    });

    await tx.account.update({
      where: { id: bill.accountId },
      data: { balanceCents: { increment: bill.totalCents } },
    });

    return issued;
  });

  await writeAudit({
    userId,
    action: "bill.issue",
    entityType: "Bill",
    entityId: billId,
    metadata: { invoiceNo },
  });

  return updated;
}

export async function issueBills(billIds: string[], userId: string) {
  const results = [];
  for (const id of billIds) {
    results.push(await issueBill(id, userId));
  }
  return results;
}

export async function cancelBill(billId: string, userId: string, reason: string) {
  const bill = await prisma.bill.findUniqueOrThrow({ where: { id: billId } });
  if (bill.status === "DRAFT") {
    await prisma.bill.update({
      where: { id: billId },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason },
    });
  } else if (["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(bill.status)) {
    const unpaid = bill.totalCents - bill.amountPaidCents;
    await prisma.$transaction(async (tx) => {
      await tx.bill.update({
        where: { id: billId },
        data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason },
      });
      if (unpaid > 0) {
        await tx.account.update({
          where: { id: bill.accountId },
          data: { balanceCents: { decrement: unpaid } },
        });
      }
    });
  } else {
    throw new Error("Bill cannot be cancelled in current status");
  }

  await writeAudit({
    userId,
    action: "bill.cancel",
    entityType: "Bill",
    entityId: billId,
    reason,
  });
}
