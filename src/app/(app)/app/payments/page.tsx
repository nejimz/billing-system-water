import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import { postPaymentAction, voidPaymentAction } from "@/server/actions";
import type { Role } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function PaymentsPage() {
  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const canPrint = role ? hasPermission(role, "payments.print") : false;

  const [currency, accounts, payments] = await Promise.all([
    getOrgCurrency(),
    prisma.account.findMany({
      where: { status: "ACTIVE" },
      include: { customer: true },
      orderBy: { accountNo: "asc" },
    }),
    prisma.payment.findMany({
      include: { account: { include: { customer: true } }, cashier: true },
      orderBy: { paidAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Payments</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Post collections and issue receipts</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Post payment</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={postPaymentAction} className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1 md:col-span-2">
              <Label>Account</Label>
              <select name="accountId" required className="h-9 w-full rounded-md border px-2 text-sm">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.accountNo} — {a.customer.name} (bal {formatMoney(a.balanceCents, currency)})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Amount</Label>
              <Input name="amount" type="number" step="0.01" required />
            </div>
            <div className="space-y-1">
              <Label>Method</Label>
              <select name="method" className="h-9 w-full rounded-md border px-2 text-sm">
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="CHEQUE">Cheque</option>
                <option value="MOBILE_MONEY">Mobile money</option>
                <option value="CARD">Card</option>
              </select>
            </div>
            <div>
              <Button type="submit">Post & receipt</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent payments</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Receipt</th>
                <th>Account</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Status</th>
                <th>Cashier</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-slate-100">
                  <td className="py-2 font-medium">{p.receiptNo}</td>
                  <td>{p.account.accountNo}</td>
                  <td>{formatMoney(p.amountCents, currency)}</td>
                  <td>{p.method}</td>
                  <td>
                    <Badge variant={p.status === "POSTED" ? "success" : "danger"}>{p.status}</Badge>
                  </td>
                  <td>{p.cashier?.name ?? "—"}</td>
                  <td>
                    <div className="flex flex-wrap items-center gap-2">
                      {canPrint && p.receiptNo ? (
                        <a
                          href={`/api/receipts/${p.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-sky-600 hover:underline dark:text-sky-400"
                        >
                          {p.pdfPath ? "Reprint" : "Print"}
                        </a>
                      ) : null}
                      {p.status === "POSTED" ? (
                        <form action={voidPaymentAction} className="flex gap-1">
                          <input type="hidden" name="paymentId" value={p.id} />
                          <Input name="reason" placeholder="Reason" className="h-8 w-28" required />
                          <Button size="sm" variant="destructive" type="submit">
                            Void
                          </Button>
                        </form>
                      ) : null}
                    </div>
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
