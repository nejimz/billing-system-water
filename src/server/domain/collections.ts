import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/auth/audit";
import { addDays, differenceInCalendarDays } from "date-fns";

export type PenaltySettings = {
  penaltyEnabled: boolean;
  penaltyRateBps: number;
  penaltyFixedCents: number;
  penaltyGraceDays: number;
};

/** One-time late fee: round(unpaid * rateBps/10000) + fixedCents */
export function calcLatePenalty(unpaidCents: number, settings: PenaltySettings): number {
  if (!settings.penaltyEnabled || unpaidCents <= 0) return 0;
  const pct = Math.round((unpaidCents * settings.penaltyRateBps) / 10_000);
  return Math.max(0, pct + settings.penaltyFixedCents);
}

export async function markOverdueBills(now = new Date()) {
  const result = await prisma.bill.updateMany({
    where: {
      status: { in: ["ISSUED", "PARTIALLY_PAID"] },
      dueDate: { lt: now },
    },
    data: { status: "OVERDUE" },
  });
  return result.count;
}

export async function applyLatePenalties(userId: string, now = new Date()) {
  const settings = await prisma.orgSettings.findFirst();
  if (!settings || !settings.penaltyEnabled) {
    return { applied: 0, totalPenaltyCents: 0 };
  }

  const openBills = await prisma.bill.findMany({
    where: {
      status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] },
      dueDate: { not: null },
      penaltyAppliedAt: null,
    },
    include: { account: true },
  });

  let applied = 0;
  let totalPenaltyCents = 0;

  for (const bill of openBills) {
    if (!bill.dueDate) continue;
    const graceEnd = addDays(bill.dueDate, settings.penaltyGraceDays);
    if (now < graceEnd) continue;

    const unpaidCents = bill.totalCents - bill.amountPaidCents;
    const penaltyCents = calcLatePenalty(unpaidCents, settings);
    if (penaltyCents <= 0) {
      // Mark as evaluated so we don't re-scan forever when fee is zero
      await prisma.bill.update({
        where: { id: bill.id },
        data: { penaltyAppliedAt: now, penaltyCents: 0 },
      });
      continue;
    }

    await prisma.$transaction(async (tx) => {
      await tx.adjustment.create({
        data: {
          accountId: bill.accountId,
          type: "DEBIT",
          reasonCode: "PENALTY",
          reason: `Late payment penalty for ${bill.invoiceNo ?? bill.id}`,
          amountCents: penaltyCents,
          createdById: userId === "system" ? null : userId,
        },
      });
      await tx.account.update({
        where: { id: bill.accountId },
        data: { balanceCents: { increment: penaltyCents } },
      });
      await tx.bill.update({
        where: { id: bill.id },
        data: { penaltyCents, penaltyAppliedAt: now },
      });
    });

    applied += 1;
    totalPenaltyCents += penaltyCents;
  }

  if (applied > 0) {
    await writeAudit({
      userId: userId === "system" ? undefined : userId,
      action: "collections.apply_penalties",
      entityType: "Bill",
      metadata: { applied, totalPenaltyCents },
    });
  }

  return { applied, totalPenaltyCents };
}

export async function runCollections(userId: string, now = new Date()) {
  const markedOverdue = await markOverdueBills(now);
  const penalties = await applyLatePenalties(userId, now);

  await writeAudit({
    userId: userId === "system" ? undefined : userId,
    action: "collections.run",
    entityType: "OrgSettings",
    metadata: { markedOverdue, ...penalties },
  });

  return { markedOverdue, ...penalties };
}

export type DisconnectCandidate = {
  id: string;
  accountNo: string;
  customerName: string;
  zoneCode: string;
  balanceCents: number;
  oldestDueDate: Date;
  daysPastDue: number;
};

export async function listDisconnectCandidates(now = new Date()): Promise<DisconnectCandidate[]> {
  const settings = await prisma.orgSettings.findFirst();
  const daysThreshold = settings?.disconnectDaysPastDue ?? 60;
  const minBalance = settings?.disconnectMinBalanceCents ?? 0;

  const accounts = await prisma.account.findMany({
    where: {
      status: "ACTIVE",
      balanceCents: { gte: minBalance },
    },
    include: {
      customer: true,
      zone: true,
      bills: {
        where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
        orderBy: { dueDate: "asc" },
        take: 1,
      },
    },
  });

  const candidates: DisconnectCandidate[] = [];
  for (const a of accounts) {
    const oldest = a.bills[0];
    if (!oldest?.dueDate) continue;
    const daysPastDue = differenceInCalendarDays(now, oldest.dueDate);
    if (daysPastDue < daysThreshold) continue;
    candidates.push({
      id: a.id,
      accountNo: a.accountNo,
      customerName: a.customer.name,
      zoneCode: a.zone.code,
      balanceCents: a.balanceCents,
      oldestDueDate: oldest.dueDate,
      daysPastDue,
    });
  }

  return candidates.sort((a, b) => b.daysPastDue - a.daysPastDue);
}

export async function listSuspendedAccounts() {
  return prisma.account.findMany({
    where: { status: "SUSPENDED" },
    include: {
      customer: true,
      zone: true,
      disconnectEvents: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { accountNo: "asc" },
  });
}

export async function recordDisconnect(params: {
  accountId: string;
  userId: string;
  reason?: string;
  feeCents?: number;
}) {
  const account = await prisma.account.findUniqueOrThrow({
    where: { id: params.accountId },
  });
  if (account.status !== "ACTIVE") {
    throw new Error("Only active accounts can be disconnected");
  }

  const feeCents = Math.max(0, params.feeCents ?? 0);

  await prisma.$transaction(async (tx) => {
    await tx.account.update({
      where: { id: params.accountId },
      data: { status: "SUSPENDED" },
    });
    await tx.disconnectEvent.create({
      data: {
        accountId: params.accountId,
        type: "DISCONNECT",
        reason: params.reason || "Overdue disconnection",
        feeCents,
        createdById: params.userId,
      },
    });
    if (feeCents > 0) {
      await tx.adjustment.create({
        data: {
          accountId: params.accountId,
          type: "DEBIT",
          reasonCode: "DISCONNECT_FEE",
          reason: params.reason || "Disconnection fee",
          amountCents: feeCents,
          createdById: params.userId,
        },
      });
      await tx.account.update({
        where: { id: params.accountId },
        data: { balanceCents: { increment: feeCents } },
      });
    }
  });

  await writeAudit({
    userId: params.userId,
    action: "disconnect.record",
    entityType: "Account",
    entityId: params.accountId,
    reason: params.reason,
    metadata: { feeCents },
  });
}

export async function recordReconnect(params: {
  accountId: string;
  userId: string;
  reason?: string;
  feeCents?: number;
}) {
  const account = await prisma.account.findUniqueOrThrow({
    where: { id: params.accountId },
  });
  if (account.status !== "SUSPENDED") {
    throw new Error("Only suspended accounts can be reconnected");
  }

  const feeCents = Math.max(0, params.feeCents ?? 0);

  await prisma.$transaction(async (tx) => {
    await tx.account.update({
      where: { id: params.accountId },
      data: { status: "ACTIVE" },
    });
    await tx.disconnectEvent.create({
      data: {
        accountId: params.accountId,
        type: "RECONNECT",
        reason: params.reason || "Service reconnection",
        feeCents,
        createdById: params.userId,
      },
    });
    if (feeCents > 0) {
      await tx.adjustment.create({
        data: {
          accountId: params.accountId,
          type: "DEBIT",
          reasonCode: "RECONNECT_FEE",
          reason: params.reason || "Reconnection fee",
          amountCents: feeCents,
          createdById: params.userId,
        },
      });
      await tx.account.update({
        where: { id: params.accountId },
        data: { balanceCents: { increment: feeCents } },
      });
    }
  });

  await writeAudit({
    userId: params.userId,
    action: "disconnect.reconnect",
    entityType: "Account",
    entityId: params.accountId,
    reason: params.reason,
    metadata: { feeCents },
  });
}

/** Resolve open-bill status after payment void, preserving OVERDUE when past due. */
export function openBillStatusAfterVoid(
  amountPaidCents: number,
  totalCents: number,
  dueDate: Date | null,
  now = new Date(),
): "ISSUED" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" {
  if (amountPaidCents >= totalCents) return "PAID";
  if (amountPaidCents > 0) {
    if (dueDate && dueDate < now) return "OVERDUE";
    return "PARTIALLY_PAID";
  }
  if (dueDate && dueDate < now) return "OVERDUE";
  return "ISSUED";
}
