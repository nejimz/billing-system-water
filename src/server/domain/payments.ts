import { prisma } from "@/lib/db";
import type { PaymentMethod } from "@prisma/client";
import { writeAudit } from "@/server/auth/audit";
import { isSameDay } from "date-fns";
import { openBillStatusAfterVoid } from "@/server/domain/collections";
import { allocateDocNo } from "@/server/domain/doc-numbers";

export async function postPayment(params: {
  accountId: string;
  amountCents: number;
  method: PaymentMethod;
  cashierId: string;
  terminalId: string;
  referenceNo?: string | null;
}) {
  if (params.amountCents <= 0) throw new Error("Amount must be positive");
  if (!params.terminalId) throw new Error("Select a payment terminal");

  const terminal = await prisma.terminal.findUnique({ where: { id: params.terminalId } });
  if (!terminal || !terminal.active) {
    throw new Error("Selected terminal is missing or inactive");
  }

  const account = await prisma.account.findUniqueOrThrow({
    where: { id: params.accountId },
  });

  const openBills = await prisma.bill.findMany({
    where: {
      accountId: params.accountId,
      status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] },
    },
    orderBy: [{ dueDate: "asc" }, { issuedAt: "asc" }],
  });

  let remaining = params.amountCents;
  const allocations: { billId: string; amountCents: number }[] = [];

  for (const bill of openBills) {
    if (remaining <= 0) break;
    const due = bill.totalCents - bill.amountPaidCents;
    if (due <= 0) continue;
    const alloc = Math.min(remaining, due);
    allocations.push({ billId: bill.id, amountCents: alloc });
    remaining -= alloc;
  }

  const referenceNo = params.referenceNo?.trim() || null;

  const payment = await prisma.$transaction(async (tx) => {
    const receiptNo = await allocateDocNo("receipt", tx);

    const p = await tx.payment.create({
      data: {
        accountId: params.accountId,
        amountCents: params.amountCents,
        method: params.method,
        referenceNo,
        receiptNo,
        cashierId: params.cashierId,
        terminalId: params.terminalId,
        allocations: {
          create: allocations,
        },
      },
      include: { allocations: true },
    });

    for (const a of allocations) {
      const bill = await tx.bill.findUniqueOrThrow({ where: { id: a.billId } });
      const paid = bill.amountPaidCents + a.amountCents;
      const status = paid >= bill.totalCents ? "PAID" : "PARTIALLY_PAID";
      await tx.bill.update({
        where: { id: a.billId },
        data: { amountPaidCents: paid, status },
      });
    }

    await tx.account.update({
      where: { id: account.id },
      data: { balanceCents: { decrement: params.amountCents } },
    });

    return p;
  });

  await writeAudit({
    userId: params.cashierId,
    action: "payment.post",
    entityType: "Payment",
    entityId: payment.id,
    metadata: {
      receiptNo: payment.receiptNo,
      amountCents: params.amountCents,
      referenceNo,
      terminalId: params.terminalId,
      terminalCode: terminal.code,
    },
  });

  return payment;
}

export async function voidPayment(params: {
  paymentId: string;
  userId: string;
  role: string;
  reason: string;
}) {
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { id: params.paymentId },
    include: { allocations: true },
  });

  if (payment.status === "VOIDED") throw new Error("Payment already voided");

  const isOwn = payment.cashierId === params.userId;
  const isSameCalendarDay = isSameDay(payment.paidAt, new Date());

  // Cashiers may only void their own payments posted today (calendar day on server).
  if (params.role === "CASHIER") {
    if (!isOwn) {
      throw new Error("You can only void payments you posted yourself");
    }
    if (!isSameCalendarDay) {
      throw new Error(
        "Cashiers can only void payments posted today. Ask Billing or Admin to void older receipts.",
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const a of payment.allocations) {
      const bill = await tx.bill.findUniqueOrThrow({ where: { id: a.billId } });
      const paid = Math.max(0, bill.amountPaidCents - a.amountCents);
      let status = bill.status;
      if (bill.status !== "CANCELLED") {
        status = openBillStatusAfterVoid(paid, bill.totalCents, bill.dueDate);
      }
      await tx.bill.update({
        where: { id: a.billId },
        data: { amountPaidCents: paid, status },
      });
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "VOIDED",
        voidedAt: new Date(),
        voidReason: params.reason,
      },
    });

    await tx.account.update({
      where: { id: payment.accountId },
      data: { balanceCents: { increment: payment.amountCents } },
    });
  });

  await writeAudit({
    userId: params.userId,
    action: "payment.void",
    entityType: "Payment",
    entityId: payment.id,
    reason: params.reason,
  });
}

export function agingBuckets(balanceCents: number, oldestUnpaidDue: Date | null, now = new Date()) {
  if (balanceCents <= 0 || !oldestUnpaidDue) {
    return { current: 0, d30: 0, d60: 0, d90: 0 };
  }
  const days = Math.floor((now.getTime() - oldestUnpaidDue.getTime()) / (1000 * 60 * 60 * 24));
  if (days <= 30) return { current: balanceCents, d30: 0, d60: 0, d90: 0 };
  if (days <= 60) return { current: 0, d30: balanceCents, d60: 0, d90: 0 };
  if (days <= 90) return { current: 0, d30: 0, d60: balanceCents, d90: 0 };
  return { current: 0, d30: 0, d60: 0, d90: balanceCents };
}
