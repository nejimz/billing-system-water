import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/server/auth/permissions";
import type { Role } from "@prisma/client";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session.user.role as Role;
  if (
    !hasPermission(role, "payments.post") &&
    !hasPermission(role, "accounts.read") &&
    !hasPermission(role, "meters.manage")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  if (q.length < 1) {
    return NextResponse.json({ accounts: [] });
  }

  const accounts = await prisma.account.findMany({
    where: {
      status: "ACTIVE",
      OR: [
        { accountNo: { contains: q, mode: "insensitive" } },
        { serviceAddress: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
        { customer: { phone: { contains: q, mode: "insensitive" } } },
        {
          connections: {
            some: { meters: { some: { serialNo: { contains: q, mode: "insensitive" } } } },
          },
        },
      ],
    },
    include: { customer: true, zone: true },
    orderBy: { accountNo: "asc" },
    take: 20,
  });

  return NextResponse.json({
    accounts: accounts.map((a) => ({
      id: a.id,
      accountNo: a.accountNo,
      customerName: a.customer.name,
      serviceAddress: a.serviceAddress,
      zoneCode: a.zone.code,
      balanceCents: a.balanceCents,
    })),
  });
}
