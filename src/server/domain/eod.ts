import { endOfDay, startOfDay } from "date-fns";
import { prisma } from "@/lib/db";

export type EodRow = {
  terminalId: string | null;
  terminalCode: string;
  terminalName: string;
  cashierId: string | null;
  cashierName: string;
  method: string;
  count: number;
  totalCents: number;
};

export async function getEodCollections(params: {
  date: Date;
  cashierId?: string | null;
}): Promise<EodRow[]> {
  const from = startOfDay(params.date);
  const to = endOfDay(params.date);

  const payments = await prisma.payment.findMany({
    where: {
      status: "POSTED",
      paidAt: { gte: from, lte: to },
      ...(params.cashierId ? { cashierId: params.cashierId } : {}),
    },
    include: {
      terminal: true,
      cashier: true,
    },
  });

  const map = new Map<string, EodRow>();
  for (const p of payments) {
    const key = `${p.terminalId ?? "none"}|${p.cashierId ?? "none"}|${p.method}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.totalCents += p.amountCents;
    } else {
      map.set(key, {
        terminalId: p.terminalId,
        terminalCode: p.terminal?.code ?? "—",
        terminalName: p.terminal?.name ?? "Unassigned",
        cashierId: p.cashierId,
        cashierName: p.cashier?.name ?? "—",
        method: p.method,
        count: 1,
        totalCents: p.amountCents,
      });
    }
  }

  return [...map.values()].sort((a, b) => {
    const t = a.terminalCode.localeCompare(b.terminalCode);
    if (t !== 0) return t;
    const c = a.cashierName.localeCompare(b.cashierName);
    if (c !== 0) return c;
    return a.method.localeCompare(b.method);
  });
}

export function eodRowsToCsv(rows: EodRow[]): string {
  const lines = [
    "terminalCode,terminalName,cashierName,method,count,totalCents",
    ...rows.map(
      (r) =>
        `${r.terminalCode},${JSON.stringify(r.terminalName)},${JSON.stringify(r.cashierName)},${r.method},${r.count},${r.totalCents}`,
    ),
  ];
  return lines.join("\n");
}
