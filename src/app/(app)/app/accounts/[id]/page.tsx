import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { formatMoney, formatM3, cn } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import { addNoteAction, postAdjustmentAction } from "@/server/actions";
import { agingBuckets } from "@/server/domain/payments";
import type { AccountStatus, BillStatus, MeterStatus, PaymentStatus, Role } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function formatLocalDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function classLabel(value: string) {
  switch (value) {
    case "RESIDENTIAL":
      return "Residential";
    case "COMMERCIAL":
      return "Commercial";
    case "INDUSTRIAL":
      return "Industrial";
    case "GOVERNMENT":
      return "Government";
    default:
      return value;
  }
}

function accountStatusVariant(
  status: AccountStatus,
): "default" | "success" | "warn" | "danger" | "muted" {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "SUSPENDED":
      return "warn";
    case "CLOSED":
      return "danger";
    case "PENDING":
      return "muted";
    default:
      return "muted";
  }
}

function meterStatusVariant(
  status: MeterStatus,
): "default" | "success" | "warn" | "danger" | "muted" {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "FAULTY":
      return "danger";
    case "REPLACED":
      return "warn";
    case "REMOVED":
      return "muted";
    default:
      return "muted";
  }
}

function billStatusVariant(status: BillStatus): "default" | "success" | "warn" | "danger" | "muted" {
  switch (status) {
    case "PAID":
      return "success";
    case "OVERDUE":
      return "danger";
    case "PARTIALLY_PAID":
    case "ISSUED":
      return "warn";
    case "CANCELLED":
      return "muted";
    default:
      return "default";
  }
}

function paymentStatusVariant(
  status: PaymentStatus,
): "default" | "success" | "warn" | "danger" | "muted" {
  switch (status) {
    case "POSTED":
      return "success";
    case "VOIDED":
      return "danger";
    default:
      return "muted";
  }
}

function billStatusLabel(status: BillStatus) {
  switch (status) {
    case "PARTIALLY_PAID":
      return "Partial";
    default:
      return status.charAt(0) + status.slice(1).toLowerCase();
  }
}

const selectClass =
  "h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900";

export default async function AccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const canPrint = role ? hasPermission(role, "payments.print") : false;
  const canNote = role ? hasPermission(role, "notes.create") : false;
  const canAdjust = role ? hasPermission(role, "adjustments.post") : false;
  const canPay = role ? hasPermission(role, "payments.post") : false;

  const [currency, account] = await Promise.all([
    getOrgCurrency(),
    prisma.account.findUnique({
      where: { id },
      include: {
        customer: true,
        zone: true,
        tariffPlan: true,
        bills: { orderBy: { createdAt: "desc" }, take: 10 },
        payments: { orderBy: { paidAt: "desc" }, take: 10 },
        notes: { orderBy: { createdAt: "desc" }, include: { createdBy: true }, take: 12 },
        connections: { include: { meters: true } },
      },
    }),
  ]);
  if (!account) notFound();

  const meters = account.connections.flatMap((c) =>
    c.meters.map((m) => ({ ...m, connectionLabel: c.label })),
  );
  const oldestDue = account.bills.find((b) =>
    ["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(b.status),
  )?.dueDate;
  const aging = agingBuckets(account.balanceCents, oldestDue ?? null);
  const agingRows = [
    { label: "0–30", amount: aging.current },
    { label: "31–60", amount: aging.d30 },
    { label: "61–90", amount: aging.d60 },
    { label: "90+", amount: aging.d90 },
  ];
  const balanceOwed = account.balanceCents > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <Link
            href="/app/accounts"
            className="text-sm text-teal-700 hover:underline dark:text-teal-400"
          >
            ← Accounts
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">{account.accountNo}</h1>
            <Badge variant={accountStatusVariant(account.status)}>
              {account.status.charAt(0) + account.status.slice(1).toLowerCase()}
            </Badge>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">{account.customer.name}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{account.serviceAddress}</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Zone <span className="font-medium text-slate-700 dark:text-slate-200">{account.zone.code}</span>
              {account.zone.name ? ` · ${account.zone.name}` : ""}
            </span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span>{classLabel(account.customerClass)}</span>
            {account.customer.phone ? (
              <>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span>{account.customer.phone}</span>
              </>
            ) : null}
          </div>
        </div>
        {canPay ? (
          <Button asChild>
            <Link href="/app/payments">Collect payment</Link>
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="sm:col-span-2 xl:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Outstanding balance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                "text-2xl font-semibold tabular-nums tracking-tight",
                balanceOwed && "text-amber-800 dark:text-amber-300",
              )}
            >
              {formatMoney(account.balanceCents, currency)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Tariff
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold">{account.tariffPlan?.code ?? "—"}</div>
            {account.tariffPlan?.name ? (
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {account.tariffPlan.name}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Meters
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold tabular-nums">{meters.length}</div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {meters.filter((m) => m.status === "ACTIVE").length} active
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Open bills
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold tabular-nums">
              {
                account.bills.filter((b) =>
                  ["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(b.status),
                ).length
              }
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">In recent list</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Aging</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {agingRows.map((row) => (
              <div
                key={row.label}
                className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  {row.label} days
                </div>
                <div
                  className={cn(
                    "mt-1 text-sm font-semibold tabular-nums",
                    row.amount > 0 && "text-amber-800 dark:text-amber-300",
                  )}
                >
                  {formatMoney(row.amount, currency)}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-baseline justify-between gap-3">
              <CardTitle>Meters</CardTitle>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                {meters.length}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            {meters.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No meters on this account
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {meters.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{m.serialNo}</span>
                        <Badge variant={meterStatusVariant(m.status)}>
                          {m.status.charAt(0) + m.status.slice(1).toLowerCase()}
                        </Badge>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {m.connectionLabel ? `${m.connectionLabel} · ` : ""}
                        {m.sizeMm ? `${m.sizeMm} mm` : "Size —"}
                        {m.installDate ? ` · Installed ${formatLocalDate(m.installDate)}` : ""}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">
                        Last reading
                      </div>
                      <div className="font-semibold tabular-nums">
                        {formatM3(m.lastReading.toString())}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-baseline justify-between gap-3">
              <CardTitle>Notes</CardTitle>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                {account.notes.length}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {canNote ? (
              <form action={addNoteAction} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input type="hidden" name="accountId" value={account.id} />
                <Input
                  name="body"
                  required
                  placeholder="Add a note or complaint…"
                  className="flex-1"
                />
                <Button type="submit" size="sm" className="shrink-0">
                  Save
                </Button>
              </form>
            ) : null}
            {account.notes.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                No notes yet
              </p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {account.notes.map((n) => (
                  <li
                    key={n.id}
                    className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {n.createdBy?.name ?? "System"} · {formatLocalDate(n.createdAt)}
                    </div>
                    <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">{n.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {canAdjust ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Post adjustment</CardTitle>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Credit or debit the account balance with a coded reason
            </p>
          </CardHeader>
          <CardContent>
            <form
              action={postAdjustmentAction}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
            >
              <input type="hidden" name="accountId" value={account.id} />
              <div className="space-y-1">
                <Label>Type</Label>
                <select name="type" className={selectClass}>
                  <option value="CREDIT">Credit</option>
                  <option value="DEBIT">Debit</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Amount</Label>
                <Input name="amount" type="number" step="0.01" min="0.01" required />
              </div>
              <div className="space-y-1">
                <Label>Reason code</Label>
                <select name="reasonCode" defaultValue="LEAK" className={selectClass}>
                  <option value="LEAK">LEAK — Leak relief</option>
                  <option value="PENALTY">PENALTY — Late penalty</option>
                  <option value="PENALTY_WAIVE">PENALTY_WAIVE — Waive penalty</option>
                  <option value="DISCONNECT_FEE">DISCONNECT_FEE</option>
                  <option value="RECONNECT_FEE">RECONNECT_FEE</option>
                  <option value="WRITE_OFF">WRITE_OFF</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2 lg:col-span-1">
                <Label>Reason</Label>
                <Input name="reason" required placeholder="Brief explanation" />
              </div>
              <div>
                <Button type="submit" className="w-full lg:w-auto">
                  Post
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-baseline justify-between gap-3">
              <CardTitle>Recent bills</CardTitle>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                Last {account.bills.length || 0}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            {account.bills.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No bills for this account yet
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {account.bills.map((b) => {
                  const remaining = Math.max(0, b.totalCents - b.amountPaidCents);
                  const showRemaining =
                    remaining > 0 &&
                    ["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(b.status);
                  return (
                    <li
                      key={b.id}
                      className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium tabular-nums">
                            {b.invoiceNo ?? "Draft"}
                          </span>
                          <Badge variant={billStatusVariant(b.status)}>
                            {billStatusLabel(b.status)}
                          </Badge>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {formatLocalDate(b.periodStart)} – {formatLocalDate(b.periodEnd)}
                          {b.dueDate ? ` · Due ${formatLocalDate(b.dueDate)}` : ""}
                          {` · ${formatM3(b.consumptionM3.toString())}`}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-semibold tabular-nums">
                          {formatMoney(b.totalCents, currency)}
                        </div>
                        {showRemaining ? (
                          <div
                            className={cn(
                              "mt-0.5 text-xs tabular-nums",
                              b.status === "OVERDUE"
                                ? "text-red-700 dark:text-red-400"
                                : "text-amber-800 dark:text-amber-300",
                            )}
                          >
                            {formatMoney(remaining, currency)} due
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-baseline justify-between gap-3">
              <CardTitle>Recent payments</CardTitle>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                Last {account.payments.length || 0}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            {account.payments.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No payments posted yet
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {account.payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium tabular-nums">{p.receiptNo ?? "—"}</span>
                        <Badge variant={paymentStatusVariant(p.status)}>
                          {p.status.charAt(0) + p.status.slice(1).toLowerCase()}
                        </Badge>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {formatLocalDate(p.paidAt)} · {p.method}
                        {p.referenceNo ? ` · Ref ${p.referenceNo}` : ""}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <div
                        className={cn(
                          "font-semibold tabular-nums",
                          p.status === "VOIDED" &&
                            "text-slate-400 line-through dark:text-slate-500",
                        )}
                      >
                        {formatMoney(p.amountCents, currency)}
                      </div>
                      {canPrint && p.receiptNo && p.status === "POSTED" ? (
                        <a
                          href={`/api/receipts/${p.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                        >
                          {p.pdfPath ? "Reprint" : "Print"}
                        </a>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
