import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/server/auth/permissions";
import type { Role } from "@prisma/client";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session.user.role as Role;
  if (!hasPermission(role, "payments.post") && !hasPermission(role, "accounts.read")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const account = await prisma.account.findUnique({
    where: { id },
    include: {
      customer: true,
      zone: true,
      bills: {
        where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
        orderBy: [{ dueDate: "asc" }, { issuedAt: "asc" }],
      },
    },
  });

  if (!account) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: account.id,
    accountNo: account.accountNo,
    customerName: account.customer.name,
    serviceAddress: account.serviceAddress,
    zoneCode: account.zone.code,
    balanceCents: account.balanceCents,
    status: account.status,
    openBills: account.bills.map((b) => ({
      id: b.id,
      invoiceNo: b.invoiceNo,
      dueDate: b.dueDate?.toISOString() ?? null,
      status: b.status,
      unpaidCents: Math.max(0, b.totalCents - b.amountPaidCents),
      totalCents: b.totalCents,
      amountPaidCents: b.amountPaidCents,
    })),
  });
}
