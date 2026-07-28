import Link from "next/link";
import { prisma } from "@/lib/db";
import { endOfDay, startOfDay } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const PAGE_SIZE = 20;

const KNOWN_ACTIONS = [
  "payment.post",
  "payment.void",
  "bill.issue",
  "bill.cancel",
  "bills.generate_drafts",
  "reading.create",
  "reading.approve",
  "collections.run",
  "collections.apply_penalties",
  "disconnect.record",
  "disconnect.reconnect",
  "meter.replace",
  "adjustment.post",
];

function parseLocalDate(value?: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatLocalDateTime(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function metadataSummary(metadata: unknown): string {
  if (metadata == null) return "—";
  try {
    const text = JSON.stringify(metadata);
    if (!text || text === "{}") return "—";
    return text.length > 80 ? `${text.slice(0, 77)}…` : text;
  } catch {
    return "—";
  }
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    q?: string;
    action?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const params = await searchParams;
  const q = (params.q || "").trim();
  const actionFilter = (params.action || "").trim();
  const fromDate = parseLocalDate(params.from);
  const toDate = parseLocalDate(params.to);
  const requestedPage = Math.max(1, Number(params.page) || 1);

  const actionGroups = await prisma.auditLog.groupBy({
    by: ["action"],
    _count: { _all: true },
    orderBy: { _count: { action: "desc" } },
    take: 40,
  });
  const actionOptions = Array.from(
    new Set([...KNOWN_ACTIONS, ...actionGroups.map((g) => g.action)]),
  ).sort();

  const where = {
    ...(actionFilter ? { action: actionFilter } : {}),
    ...(fromDate || toDate
      ? {
          createdAt: {
            ...(fromDate ? { gte: startOfDay(fromDate) } : {}),
            ...(toDate ? { lte: endOfDay(toDate) } : {}),
          },
        }
      : {}),
    ...(q
      ? {
          OR: [
            { action: { contains: q, mode: "insensitive" as const } },
            { entityType: { contains: q, mode: "insensitive" as const } },
            { entityId: { contains: q, mode: "insensitive" as const } },
            { reason: { contains: q, mode: "insensitive" as const } },
            { user: { email: { contains: q, mode: "insensitive" as const } } },
            { user: { name: { contains: q, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const total = await prisma.auditLog.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const skip = (currentPage - 1) * PAGE_SIZE;

  const logs = await prisma.auditLog.findMany({
    where,
    include: { user: true },
    orderBy: { createdAt: "desc" },
    skip,
    take: PAGE_SIZE,
  });

  function hrefFor(nextPage: number) {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (actionFilter) sp.set("action", actionFilter);
    if (params.from) sp.set("from", params.from);
    if (params.to) sp.set("to", params.to);
    if (nextPage > 1) sp.set("page", String(nextPage));
    const qs = sp.toString();
    return qs ? `/app/audit?${qs}` : "/app/audit";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Audit log</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Money-affecting and sensitive actions
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle>
            Events
            <span className="ml-2 text-sm font-normal text-slate-500">({total})</span>
          </CardTitle>
          <form className="flex w-full flex-wrap gap-2 lg:w-auto" method="get">
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search action, user, entity, reason…"
              className="lg:w-56"
            />
            <select
              name="action"
              defaultValue={actionFilter}
              className="h-9 max-w-48 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="">All actions</option>
              {actionOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <Input name="from" type="date" defaultValue={params.from || ""} className="w-auto" />
            <Input name="to" type="date" defaultValue={params.to || ""} className="w-auto" />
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
                  <th className="py-2 pr-3">When</th>
                  <th className="pr-3">User</th>
                  <th className="pr-3">Action</th>
                  <th className="pr-3">Entity</th>
                  <th className="pr-3">Reason</th>
                  <th>Metadata</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-slate-500">
                      {q || actionFilter || params.from || params.to
                        ? "No events match your filters."
                        : "No audit events yet."}
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr
                      key={l.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
                        {formatLocalDateTime(l.createdAt)}
                      </td>
                      <td className="pr-3">
                        {l.user?.name ?? l.user?.email ?? "—"}
                        {l.user?.email && l.user?.name ? (
                          <div className="text-xs text-slate-500">{l.user.email}</div>
                        ) : null}
                      </td>
                      <td className="pr-3 font-medium">{l.action}</td>
                      <td className="pr-3 text-slate-600 dark:text-slate-300">
                        {l.entityType}
                        {l.entityId ? (
                          <span className="text-slate-400">:{l.entityId.slice(0, 8)}</span>
                        ) : null}
                      </td>
                      <td className="pr-3 text-slate-600 dark:text-slate-300">
                        {l.reason ?? "—"}
                      </td>
                      <td className="max-w-xs truncate font-mono text-xs text-slate-500">
                        {metadataSummary(l.metadata)}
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
