import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { formatMoney, formatM3 } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import { addNoteAction, postAdjustmentAction } from "@/server/actions";
import { agingBuckets } from "@/server/domain/payments";
import type { Role } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function AccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const canPrint = role ? hasPermission(role, "payments.print") : false;

  const [currency, account] = await Promise.all([
    getOrgCurrency(),
    prisma.account.findUnique({
      where: { id },
      include: {
        customer: true,
        zone: true,
        tariffPlan: true,
        bills: { orderBy: { createdAt: "desc" }, take: 20 },
        payments: { orderBy: { paidAt: "desc" }, take: 20 },
        notes: { orderBy: { createdAt: "desc" }, include: { createdBy: true }, take: 20 },
        connections: { include: { meters: true } },
      },
    }),
  ]);
  if (!account) notFound();

  const oldestDue = account.bills.find((b) =>
    ["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(b.status),
  )?.dueDate;
  const aging = agingBuckets(account.balanceCents, oldestDue ?? null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{account.accountNo}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {account.customer.name} · {account.serviceAddress}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">Balance</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">
            {formatMoney(account.balanceCents, currency)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">Status</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge>{account.status}</Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">Tariff</CardTitle>
          </CardHeader>
          <CardContent>{account.tariffPlan?.code ?? "—"}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">Aging</CardTitle>
          </CardHeader>
          <CardContent className="text-xs space-y-1">
            <div>0–30: {formatMoney(aging.current, currency)}</div>
            <div>31–60: {formatMoney(aging.d30, currency)}</div>
            <div>61–90: {formatMoney(aging.d60, currency)}</div>
            <div>90+: {formatMoney(aging.d90, currency)}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Meters</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {account.connections.flatMap((c) =>
              c.meters.map((m) => (
                <div key={m.id} className="flex justify-between border-b py-1">
                  <span>
                    {m.serialNo} <Badge variant="muted">{m.status}</Badge>
                  </span>
                  <span>Last {formatM3(m.lastReading.toString())}</span>
                </div>
              )),
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add note</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={addNoteAction} className="space-y-2">
              <input type="hidden" name="accountId" value={account.id} />
              <Input name="body" required placeholder="Note / complaint" />
              <Button type="submit" size="sm">
                Save note
              </Button>
            </form>
            <div className="mt-4 space-y-2 text-sm">
              {account.notes.map((n) => (
                <div key={n.id} className="rounded border p-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {n.createdBy?.name ?? "System"} · {n.createdAt.toISOString().slice(0, 10)}
                  </div>
                  {n.body}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Adjustment</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={postAdjustmentAction} className="grid gap-3 md:grid-cols-4">
            <input type="hidden" name="accountId" value={account.id} />
            <div className="space-y-1">
              <Label>Type</Label>
              <select name="type" className="h-9 w-full rounded-md border px-2 text-sm">
                <option value="CREDIT">Credit</option>
                <option value="DEBIT">Debit</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Amount</Label>
              <Input name="amount" type="number" step="0.01" required />
            </div>
            <div className="space-y-1">
              <Label>Reason code</Label>
              <select
                name="reasonCode"
                defaultValue="LEAK"
                className="h-9 w-full rounded-md border px-2 text-sm"
              >
                <option value="LEAK">LEAK — Leak relief</option>
                <option value="PENALTY">PENALTY — Late penalty (manual)</option>
                <option value="PENALTY_WAIVE">PENALTY_WAIVE — Waive penalty</option>
                <option value="DISCONNECT_FEE">DISCONNECT_FEE</option>
                <option value="RECONNECT_FEE">RECONNECT_FEE</option>
                <option value="WRITE_OFF">WRITE_OFF</option>
                <option value="OTHER">OTHER</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Reason</Label>
              <Input name="reason" required />
            </div>
            <div>
              <Button type="submit">Post</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent bills</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {account.bills.map((b) => (
              <div key={b.id} className="flex justify-between border-b py-2">
                <span>
                  {b.invoiceNo ?? "DRAFT"} <Badge variant="muted">{b.status}</Badge>
                </span>
                <span>{formatMoney(b.totalCents, currency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent payments</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {account.payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 border-b py-2">
                <span>
                  {p.receiptNo} <Badge variant="muted">{p.status}</Badge>
                </span>
                <span className="flex items-center gap-3">
                  {formatMoney(p.amountCents, currency)}
                  {canPrint && p.receiptNo ? (
                    <a
                      href={`/api/receipts/${p.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-600 hover:underline dark:text-sky-400"
                    >
                      {p.pdfPath ? "Reprint" : "Print"}
                    </a>
                  ) : null}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
