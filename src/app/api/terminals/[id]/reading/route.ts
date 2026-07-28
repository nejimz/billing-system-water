import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import { getTerminalReading } from "@/server/domain/eod";
import { getOrgCurrency } from "@/lib/org";
import type { Role } from "@prisma/client";

function parseLocalDate(value: string | null): Date {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date();
  }
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session.user.role as Role;
  if (
    !hasPermission(role, "payments.post") &&
    !hasPermission(role, "reports.collections")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: terminalId } = await params;
  const url = new URL(req.url);
  const typeParam = (url.searchParams.get("type") || "").toLowerCase();
  if (typeParam !== "x" && typeParam !== "z") {
    return NextResponse.json({ error: "type must be x or z" }, { status: 400 });
  }

  const date = parseLocalDate(url.searchParams.get("date"));
  const reading = await getTerminalReading({
    type: typeParam,
    date,
    terminalId,
    cashierId: session.user.id,
  });

  if (!reading) {
    return NextResponse.json({ error: "Terminal not found" }, { status: 404 });
  }

  const currency = await getOrgCurrency();
  return NextResponse.json({ reading, currency });
}
