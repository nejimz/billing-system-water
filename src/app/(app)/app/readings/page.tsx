import Link from "next/link";
import type { ReadingStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatM3 } from "@/lib/utils";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import { approveReadingAction } from "@/server/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EnterReadingDialog } from "@/components/readings/enter-reading-dialog";
import { ImportReadingsDialog } from "@/components/readings/import-readings-dialog";

const PAGE_SIZE = 20;
const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "All statuses" },
  { value: "PENDING", label: "Pending" },
  { value: "EXCEPTION", label: "Exception" },
  { value: "APPROVED", label: "Approved" },
];

function formatLocalDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default async function ReadingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    q?: string;
    status?: string;
    created?: string;
    imported?: string;
    skipped?: string;
    approved?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;
  const q = (params.q || "").trim();
  const statusFilter = (params.status || "").trim().toUpperCase();
  const status =
    statusFilter === "PENDING" ||
    statusFilter === "EXCEPTION" ||
    statusFilter === "APPROVED"
      ? (statusFilter as ReadingStatus)
      : undefined;
  const requestedPage = Math.max(1, Number(params.page) || 1);

  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const canEnter = role ? hasPermission(role, "readings.enter") : false;
  const canImport = role ? hasPermission(role, "readings.import") : false;
  const canApprove = role ? hasPermission(role, "readings.approve") : false;

  const where = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { meter: { serialNo: { contains: q, mode: "insensitive" as const } } },
            {
              meter: {
                connection: {
                  account: { accountNo: { contains: q, mode: "insensitive" as const } },
                },
              },
            },
            {
              meter: {
                connection: {
                  account: {
                    customer: { name: { contains: q, mode: "insensitive" as const } },
                  },
                },
              },
            },
          ],
        }
      : {}),
  };

  const total = await prisma.meterReading.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const skip = (currentPage - 1) * PAGE_SIZE;

  const readings = await prisma.meterReading.findMany({
    where,
    include: {
      meter: { include: { connection: { include: { account: { include: { customer: true } } } } } },
    },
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
    return qs ? `/app/readings?${qs}` : "/app/readings";
  }

  const imported = params.imported ? Number(params.imported) : null;
  const skipped = params.skipped ? Number(params.skipped) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Meter readings</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manual entry, CSV/XLSX import, exceptions
          </p>
        </div>
        {canEnter || canImport ? (
          <div className="flex flex-wrap gap-2">
            {canImport ? <ImportReadingsDialog /> : null}
            {canEnter ? <EnterReadingDialog /> : null}
          </div>
        ) : null}
      </div>

      {params.created === "1" ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Reading saved
        </div>
      ) : null}
      {params.approved === "1" ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Reading approved
        </div>
      ) : null}
      {imported !== null && Number.isFinite(imported) ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Imported {imported} reading{imported === 1 ? "" : "s"}
          {skipped !== null && Number.isFinite(skipped) && skipped > 0
            ? ` · ${skipped} skipped`
            : ""}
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
            Readings
            <span className="ml-2 text-sm font-normal text-slate-500">({total})</span>
          </CardTitle>
          <form className="flex w-full flex-wrap gap-2 lg:w-auto" method="get">
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search meter, account, customer…"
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
                  <th className="py-2 pr-3">Date</th>
                  <th className="pr-3">Account</th>
                  <th className="pr-3">Meter</th>
                  <th className="pr-3">Prev → Curr</th>
                  <th className="pr-3">Consumption</th>
                  <th className="pr-3">Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {readings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-slate-500">
                      {q || status
                        ? "No readings match your filters."
                        : "No readings yet — enter or import the first one."}
                    </td>
                  </tr>
                ) : (
                  readings.map((r) => (
                    <tr
                      key={r.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3 tabular-nums">
                        {formatLocalDate(r.readingDate)}
                      </td>
                      <td className="pr-3">
                        <Link
                          className="text-teal-800 hover:underline dark:text-teal-400"
                          href={`/app/accounts/${r.meter.connection.account.id}`}
                        >
                          {r.meter.connection.account.accountNo}
                        </Link>
                      </td>
                      <td className="pr-3 font-medium">{r.meter.serialNo}</td>
                      <td className="pr-3 tabular-nums text-slate-600 dark:text-slate-300">
                        {r.previousValue.toString()} → {r.currentValue.toString()}
                      </td>
                      <td className="pr-3 tabular-nums">
                        {formatM3(r.consumption.toString())}
                      </td>
                      <td className="pr-3">
                        <Badge
                          variant={
                            r.status === "EXCEPTION"
                              ? "warn"
                              : r.status === "APPROVED"
                                ? "success"
                                : "muted"
                          }
                        >
                          {r.status}
                          {r.exceptionFlags.length
                            ? ` (${r.exceptionFlags.join(",")})`
                            : ""}
                        </Badge>
                      </td>
                      <td className="text-right">
                        {canApprove && r.status === "EXCEPTION" ? (
                          <form action={approveReadingAction}>
                            <input type="hidden" name="readingId" value={r.id} />
                            <Button size="sm" variant="outline" type="submit">
                              Approve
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
