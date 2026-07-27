import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function DashboardPage() {
  const [accounts, openBills, balanceAgg, exceptionReadings] = await Promise.all([
    prisma.account.count({ where: { status: "ACTIVE" } }),
    prisma.bill.count({ where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } } }),
    prisma.account.aggregate({ _sum: { balanceCents: true } }),
    prisma.meterReading.count({ where: { status: "EXCEPTION" } }),
  ]);

  const cards = [
    { label: "Active accounts", value: String(accounts) },
    { label: "Open bills", value: String(openBills) },
    { label: "AR balance", value: formatMoney(balanceAgg._sum.balanceCents ?? 0) },
    { label: "Exception readings", value: String(exceptionReadings) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Operations snapshot</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">{c.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold">{c.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
