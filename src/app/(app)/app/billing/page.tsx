import { prisma } from "@/lib/db";
import { formatMoney, formatM3 } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import {
  cancelBillAction,
  generateBillsAction,
  issueSelectedBillsAction,
} from "@/server/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function BillingPage() {
  const [currency, zones, bills] = await Promise.all([
    getOrgCurrency(),
    prisma.zone.findMany({ orderBy: { code: "asc" } }),
    prisma.bill.findMany({
      include: { account: { include: { customer: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const drafts = bills.filter((b) => b.status === "DRAFT");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Billing</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Generate drafts, review, issue invoices</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Generate draft bills</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={generateBillsAction} className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1">
              <Label>Period start</Label>
              <Input name="periodStart" type="date" required />
            </div>
            <div className="space-y-1">
              <Label>Period end</Label>
              <Input name="periodEnd" type="date" required />
            </div>
            <div className="space-y-1">
              <Label>Zone (optional)</Label>
              <select name="zoneId" className="h-9 w-full rounded-md border px-2 text-sm">
                <option value="">All zones</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <Button type="submit">Generate drafts</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {drafts.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Issue drafts ({drafts.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={issueSelectedBillsAction}>
              <table className="mb-3 w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                    <th className="py-2"></th>
                    <th>Account</th>
                    <th>Consumption</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {drafts.map((b) => (
                    <tr key={b.id} className="border-b border-slate-100">
                      <td className="py-2">
                        <input type="checkbox" name="billIds" value={b.id} defaultChecked />
                      </td>
                      <td>
                        {b.account.accountNo} — {b.account.customer.name}
                      </td>
                      <td>{formatM3(b.consumptionM3.toString())}</td>
                      <td>{formatMoney(b.totalCents, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Button type="submit">Issue selected</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>All bills</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Invoice</th>
                <th>Account</th>
                <th>Status</th>
                <th>Total</th>
                <th>Paid</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id} className="border-b border-slate-100">
                  <td className="py-2 font-medium">{b.invoiceNo ?? "—"}</td>
                  <td>{b.account.accountNo}</td>
                  <td>
                    <Badge
                      variant={
                        b.status === "PAID"
                          ? "success"
                          : b.status === "CANCELLED"
                            ? "danger"
                            : b.status === "DRAFT"
                              ? "muted"
                              : "warn"
                      }
                    >
                      {b.status}
                    </Badge>
                  </td>
                  <td>{formatMoney(b.totalCents, currency)}</td>
                  <td>{formatMoney(b.amountPaidCents, currency)}</td>
                  <td>
                    {b.status !== "CANCELLED" && b.status !== "PAID" ? (
                      <form action={cancelBillAction} className="flex gap-1">
                        <input type="hidden" name="billId" value={b.id} />
                        <Input name="reason" placeholder="Reason" className="h-8 w-32" required />
                        <Button size="sm" variant="destructive" type="submit">
                          Cancel
                        </Button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
