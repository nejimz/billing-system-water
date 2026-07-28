import Link from "next/link";
import type { BillStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatMoney, formatM3 } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { cancelBillAction } from "@/server/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GenerateBillsDialog } from "@/components/billing/generate-bills-dialog";
import { IssueBillsDialog } from "@/components/billing/issue-bills-dialog";

const PAGE_SIZE = 20;
const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "ISSUED", label: "Issued" },
  { value: "PARTIALLY_PAID", label: "Partially paid" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "PAID", label: "Paid" },
  { value: "CANCELLED", label: "Cancelled" },
];

const BILL_STATUSES = new Set<string>([
  "DRAFT",
  "ISSUED",
  "PARTIALLY_PAID",
  "OVERDUE",
  "PAID",
  "CANCELLED",
]);

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    q?: string;
    status?: string;
    generated?: string;
    skipped?: string;
    issued?: string;
    cancelled?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;
  const q = (params.q || "").trim();
  const statusRaw = (params.status || "").trim().toUpperCase();
  const status = BILL_STATUSES.has(statusRaw) ? (statusRaw as BillStatus) : undefined;
  const requestedPage = Math.max(1, Number(params.page) || 1);

  const where = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { invoiceNo: { contains: q, mode: "insensitive" as const } },
            { account: { accountNo: { contains: q, mode: "insensitive" as const } } },
            {
              account: {
                customer: { name: { contains: q, mode: "insensitive" as const } },
              },
            },
          ],
        }
      : {}),
  };

  const [currency, zones, draftBills, total] = await Promise.all([
    getOrgCurrency(),
    prisma.zone.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    prisma.bill.findMany({
      where: { status: "DRAFT" },
      include: { account: { include: { customer: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.bill.count({ where }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const skip = (currentPage - 1) * PAGE_SIZE;

  const bills = await prisma.bill.findMany({
    where,
    include: { account: { include: { customer: true } } },
    orderBy: { createdAt: "desc" },
    skip,
    take: PAGE_SIZE,
  });

  function hrefFor(nextPage: number) {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (status) sp.set("status", status);
    if (nextPage > 1) sp.set("page", String(nextPage));
    const qs = sp.toString();
    return qs ? `/app/billing?${qs}` : "/app/billing";
  }

  const generated = params.generated ? Number(params.generated) : null;
  const skipped = params.skipped ? Number(params.skipped) : null;
  const issued = params.issued ? Number(params.issued) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Billing</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Generate drafts, review, issue invoices
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <IssueBillsDialog
            currency={currency}
            drafts={draftBills.map((b) => ({
              id: b.id,
              accountNo: b.account.accountNo,
              customerName: b.account.customer.name,
              consumptionM3: b.consumptionM3.toString(),
              totalCents: b.totalCents,
            }))}
          />
          <GenerateBillsDialog
            zones={zones.map((z) => ({ id: z.id, code: z.code, name: z.name }))}
          />
        </div>
      </div>

      {generated !== null && Number.isFinite(generated) ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Generated {generated} draft{generated === 1 ? "" : "s"}
          {skipped !== null && Number.isFinite(skipped) && skipped > 0
            ? ` · ${skipped} skipped`
            : ""}
        </div>
      ) : null}
      {issued !== null && Number.isFinite(issued) ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Issued {issued} bill{issued === 1 ? "" : "s"}
        </div>
      ) : null}
      {params.cancelled === "1" ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Bill cancelled
        </div>
      ) : null}
      {params.error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {params.error}
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle>
            Bills
            <span className="ml-2 text-sm font-normal text-slate-500">({total})</span>
          </CardTitle>
          <form className="flex w-full flex-wrap gap-2 lg:w-auto" method="get">
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search invoice, account, customer…"
              className="lg:w-64"
            />
            <select
              name="status"
              defaultValue={status ?? ""}
              className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value || "all"} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline">
              Filter
            </Button>
          </form>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Invoice</th>
                  <th className="pr-3">Account</th>
                  <th className="pr-3">Customer</th>
                  <th className="pr-3">Consumption</th>
                  <th className="pr-3">Status</th>
                  <th className="pr-3 text-right">Total</th>
                  <th className="pr-3 text-right">Paid</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {bills.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-slate-500">
                      {q || status
                        ? "No bills match your filters."
                        : "No bills yet — generate drafts to get started."}
                    </td>
                  </tr>
                ) : (
                  bills.map((b) => (
                    <tr
                      key={b.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3 font-medium">{b.invoiceNo ?? "—"}</td>
                      <td className="pr-3">
                        <Link
                          className="text-teal-800 hover:underline dark:text-teal-400"
                          href={`/app/accounts/${b.account.id}`}
                        >
                          {b.account.accountNo}
                        </Link>
                      </td>
                      <td className="pr-3 text-slate-600 dark:text-slate-300">
                        {b.account.customer.name}
                      </td>
                      <td className="pr-3 tabular-nums">
                        {formatM3(b.consumptionM3.toString())}
                      </td>
                      <td className="pr-3">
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
                      <td className="pr-3 text-right tabular-nums">
                        {formatMoney(b.totalCents, currency)}
                      </td>
                      <td className="pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {formatMoney(b.amountPaidCents, currency)}
                      </td>
                      <td className="text-right">
                        {b.status !== "CANCELLED" && b.status !== "PAID" ? (
                          <form
                            action={cancelBillAction}
                            className="inline-flex items-center justify-end gap-1"
                          >
                            <input type="hidden" name="billId" value={b.id} />
                            <Input
                              name="reason"
                              placeholder="Reason"
                              className="h-8 w-28"
                              required
                            />
                            <Button size="sm" variant="destructive" type="submit">
                              Cancel
                            </Button>
                          </form>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
            <p className="text-slate-500 dark:text-slate-400">
              Page {currentPage} of {totalPages}
              {total > 0 ? (
                <span>
                  {" "}
                  · showing {skip + 1}–{Math.min(skip + PAGE_SIZE, total)} of {total}
                </span>
              ) : null}
            </p>
            <div className="flex gap-2">
              {currentPage > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={hrefFor(currentPage - 1)}>Previous</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Previous
                </Button>
              )}
              {currentPage < totalPages ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={hrefFor(currentPage + 1)}>Next</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Next
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
