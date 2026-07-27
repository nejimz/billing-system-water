import { startOfDay } from "date-fns";
import { prisma } from "@/lib/db";
import { getOrgCurrency } from "@/lib/org";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import type { Role } from "@prisma/client";
import { PaymentDesk } from "@/components/payments/payment-desk";

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ receipt?: string; error?: string; voided?: string }>;
}) {
  const { receipt, error, voided } = await searchParams;
  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const userId = session?.user?.id;
  const canPrint = role ? hasPermission(role, "payments.print") : false;
  const canVoid = role
    ? hasPermission(role, "payments.void") || hasPermission(role, "payments.void_own_same_day")
    : false;

  const dayStart = startOfDay(new Date());

  const [currency, todayPayments] = await Promise.all([
    getOrgCurrency(),
    userId
      ? prisma.payment.findMany({
          where: {
            cashierId: userId,
            paidAt: { gte: dayStart },
          },
          include: { account: { include: { customer: true } } },
          orderBy: { paidAt: "desc" },
          take: 100,
        })
      : Promise.resolve([]),
  ]);

  return (
    <PaymentDesk
      currency={currency}
      canPrint={canPrint}
      canVoid={canVoid}
      receiptId={receipt}
      flashError={error}
      flashSuccess={voided ? "Payment voided" : undefined}
      todayPayments={todayPayments.map((p) => ({
        id: p.id,
        receiptNo: p.receiptNo,
        amountCents: p.amountCents,
        method: p.method,
        referenceNo: p.referenceNo,
        status: p.status,
        pdfPath: p.pdfPath,
        accountNo: p.account.accountNo,
        customerName: p.account.customer.name,
        paidAt: p.paidAt.toISOString(),
      }))}
    />
  );
}
