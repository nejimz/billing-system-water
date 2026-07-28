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

export type TerminalReadingMethodRow = {
  method: string;
  count: number;
  totalCents: number;
};

export type TerminalReadingCashierRow = {
  cashierId: string | null;
  cashierName: string;
  count: number;
  totalCents: number;
};

export type TerminalReading = {
  type: "x" | "z";
  date: string;
  terminalId: string;
  terminalCode: string;
  terminalName: string;
  cashierId: string | null;
  cashierName: string | null;
  methods: TerminalReadingMethodRow[];
  cashiers: TerminalReadingCashierRow[];
  paymentCount: number;
  totalCents: number;
};

export async function getEodCollections(params: {
  date: Date;
  cashierId?: string | null;
  terminalId?: string | null;
}): Promise<EodRow[]> {
  const from = startOfDay(params.date);
  const to = endOfDay(params.date);

  const payments = await prisma.payment.findMany({
    where: {
      status: "POSTED",
      paidAt: { gte: from, lte: to },
      ...(params.cashierId ? { cashierId: params.cashierId } : {}),
      ...(params.terminalId ? { terminalId: params.terminalId } : {}),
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

/** X = current cashier on terminal; Z = all cashiers on terminal for the day. */
export async function getTerminalReading(params: {
  type: "x" | "z";
  date: Date;
  terminalId: string;
  cashierId?: string | null;
}): Promise<TerminalReading | null> {
  const terminal = await prisma.terminal.findUnique({
    where: { id: params.terminalId },
    select: { id: true, code: true, name: true },
  });
  if (!terminal) return null;

  const cashierId = params.type === "x" ? params.cashierId ?? null : null;
  if (params.type === "x" && !cashierId) {
    return {
      type: "x",
      date: formatReadingDate(params.date),
      terminalId: terminal.id,
      terminalCode: terminal.code,
      terminalName: terminal.name,
      cashierId: null,
      cashierName: null,
      methods: [],
      cashiers: [],
      paymentCount: 0,
      totalCents: 0,
    };
  }

  let cashierName: string | null = null;
  if (cashierId) {
    const user = await prisma.user.findUnique({
      where: { id: cashierId },
      select: { name: true, email: true },
    });
    cashierName = user?.name ?? user?.email ?? "—";
  }

  const rows = await getEodCollections({
    date: params.date,
    terminalId: terminal.id,
    cashierId,
  });

  const methodMap = new Map<string, TerminalReadingMethodRow>();
  const cashierMap = new Map<string, TerminalReadingCashierRow>();
  let paymentCount = 0;
  let totalCents = 0;

  for (const row of rows) {
    paymentCount += row.count;
    totalCents += row.totalCents;

    const method = methodMap.get(row.method) ?? {
      method: row.method,
      count: 0,
      totalCents: 0,
    };
    method.count += row.count;
    method.totalCents += row.totalCents;
    methodMap.set(row.method, method);

    const cKey = row.cashierId ?? "none";
    const cashier = cashierMap.get(cKey) ?? {
      cashierId: row.cashierId,
      cashierName: row.cashierName,
      count: 0,
      totalCents: 0,
    };
    cashier.count += row.count;
    cashier.totalCents += row.totalCents;
    cashierMap.set(cKey, cashier);
  }

  return {
    type: params.type,
    date: formatReadingDate(params.date),
    terminalId: terminal.id,
    terminalCode: terminal.code,
    terminalName: terminal.name,
    cashierId,
    cashierName,
    methods: [...methodMap.values()].sort((a, b) => a.method.localeCompare(b.method)),
    cashiers: [...cashierMap.values()].sort((a, b) => a.cashierName.localeCompare(b.cashierName)),
    paymentCount,
    totalCents,
  };
}

function formatReadingDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
