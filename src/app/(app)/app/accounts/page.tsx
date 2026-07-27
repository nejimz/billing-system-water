import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { createAccountAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const [currency, customers, zones, tariffs, accounts] = await Promise.all([
    getOrgCurrency(),
    prisma.customer.findMany({ orderBy: { name: "asc" } }),
    prisma.zone.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    prisma.tariffPlan.findMany({ where: { active: true } }),
    prisma.account.findMany({
      where: q
        ? {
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
          }
        : undefined,
      include: { customer: true, zone: true },
      orderBy: { accountNo: "asc" },
      take: 100,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Accounts</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Billing accounts and balances</p>
      </div>

      <form className="flex gap-2">
        <Input name="q" placeholder="Search account, meter, name, phone…" defaultValue={q} />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>New account</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createAccountAction} className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label>Account no</Label>
              <Input name="accountNo" required />
            </div>
            <div className="space-y-1">
              <Label>Customer</Label>
              <select name="customerId" required className="h-9 w-full rounded-md border px-2 text-sm">
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Zone</Label>
              <select name="zoneId" required className="h-9 w-full rounded-md border px-2 text-sm">
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code} — {z.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Tariff plan</Label>
              <select name="tariffPlanId" className="h-9 w-full rounded-md border px-2 text-sm">
                <option value="">—</option>
                {tariffs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Class</Label>
              <select name="customerClass" className="h-9 w-full rounded-md border px-2 text-sm">
                <option value="RESIDENTIAL">Residential</option>
                <option value="COMMERCIAL">Commercial</option>
                <option value="INDUSTRIAL">Industrial</option>
                <option value="GOVERNMENT">Government</option>
              </select>
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label>Service address</Label>
              <Input name="serviceAddress" required />
            </div>
            <div>
              <Button type="submit">Create</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Accounts</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Account</th>
                <th>Customer</th>
                <th>Zone</th>
                <th>Status</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id} className="border-b border-slate-100">
                  <td className="py-2">
                    <Link className="font-medium text-teal-800 hover:underline" href={`/app/accounts/${a.id}`}>
                      {a.accountNo}
                    </Link>
                  </td>
                  <td>{a.customer.name}</td>
                  <td>{a.zone.code}</td>
                  <td>
                    <Badge variant={a.status === "ACTIVE" ? "success" : "muted"}>{a.status}</Badge>
                  </td>
                  <td>{formatMoney(a.balanceCents, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
