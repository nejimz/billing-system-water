import { prisma } from "@/lib/db";
import { formatMoney, formatM3 } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ReportsPage() {
  const [bills, payments, missing, accounts] = await Promise.all([
    prisma.bill.findMany({
      where: { status: { not: "CANCELLED" }, issuedAt: { not: null } },
      include: { account: true },
      orderBy: { issuedAt: "desc" },
      take: 50,
    }),
    prisma.payment.findMany({
      where: { status: "POSTED" },
      include: { cashier: true, account: true },
      orderBy: { paidAt: "desc" },
      take: 50,
    }),
    prisma.account.findMany({
      where: {
        status: "ACTIVE",
        connections: {
          some: {
            meters: {
              some: {
                status: "ACTIVE",
                readings: { none: { status: "APPROVED" } },
              },
            },
          },
        },
      },
      include: { customer: true },
      take: 50,
    }),
    prisma.account.findMany({
      where: { balanceCents: { gt: 0 } },
      include: { customer: true },
      orderBy: { balanceCents: "desc" },
      take: 50,
    }),
  ]);

  const billedTotal = bills.reduce((s, b) => s + b.totalCents, 0);
  const collectedTotal = payments.reduce((s, p) => s + p.amountCents, 0);

  const csvBilling = [
    "invoiceNo,accountNo,status,totalCents,paidCents",
    ...bills.map(
      (b) =>
        `${b.invoiceNo},${b.account.accountNo},${b.status},${b.totalCents},${b.amountPaidCents}`,
    ),
  ].join("\n");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reports</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Billing, collections, aging, missing readings</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">Issued (listed)</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">{formatMoney(billedTotal)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">Collected (listed)</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">{formatMoney(collectedTotal)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">AR accounts</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">{accounts.length}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Billing register</CardTitle>
        </CardHeader>
        <CardContent>
          <a
            className="mb-3 inline-block text-sm text-teal-700 underline"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvBilling)}`}
            download="billing-register.csv"
          >
            Export CSV
          </a>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Invoice</th>
                <th>Account</th>
                <th>Status</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id} className="border-b border-slate-100">
                  <td className="py-2">{b.invoiceNo}</td>
                  <td>{b.account.accountNo}</td>
                  <td>{b.status}</td>
                  <td>{formatMoney(b.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Collections</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Receipt</th>
                <th>Account</th>
                <th>Cashier</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-slate-100">
                  <td className="py-2">{p.receiptNo}</td>
                  <td>{p.account.accountNo}</td>
                  <td>{p.cashier?.name ?? "—"}</td>
                  <td>{formatMoney(p.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Aging (positive balances)</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {accounts.map((a) => (
              <div key={a.id} className="flex justify-between border-b py-2">
                <span>
                  {a.accountNo} — {a.customer.name}
                </span>
                <span>{formatMoney(a.balanceCents)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Accounts with no approved readings</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {missing.length === 0 ? (
              <div className="text-slate-500 dark:text-slate-400">None in sample filter</div>
            ) : (
              missing.map((a) => (
                <div key={a.id} className="border-b py-2">
                  {a.accountNo} — {a.customer.name}
                </div>
              ))
            )}
            <p className="mt-2 text-xs text-slate-400">
              Tip: consumption reports use {formatM3(0)} baseline in bill lines.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
