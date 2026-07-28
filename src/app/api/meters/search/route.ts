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
    !hasPermission(role, "meters.manage") &&
    !hasPermission(role, "meters.read") &&
    !hasPermission(role, "meters.replace") &&
    !hasPermission(role, "readings.enter") &&
    !hasPermission(role, "readings.import") &&
    !hasPermission(role, "readings.approve")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const activeOnly = searchParams.get("active") === "1";
  if (q.length < 1) {
    return NextResponse.json({ meters: [] });
  }

  const meters = await prisma.meter.findMany({
    where: {
      ...(activeOnly ? { status: "ACTIVE" } : {}),
      OR: [
        { serialNo: { contains: q, mode: "insensitive" } },
        { connection: { account: { accountNo: { contains: q, mode: "insensitive" } } } },
        {
          connection: {
            account: { customer: { name: { contains: q, mode: "insensitive" } } },
          },
        },
      ],
    },
    include: {
      connection: { include: { account: { include: { customer: true } } } },
    },
    orderBy: { serialNo: "asc" },
    take: 20,
  });

  return NextResponse.json({
    meters: meters.map((m) => ({
      id: m.id,
      serialNo: m.serialNo,
      status: m.status,
      lastReading: m.lastReading.toString(),
      accountNo: m.connection.account.accountNo,
      customerName: m.connection.account.customer.name,
    })),
  });
}
