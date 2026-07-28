import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import {
  listDisconnectCandidates,
  listSuspendedAccounts,
} from "@/server/domain/collections";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import type { Role } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RunCollectionsButton } from "@/components/collections/run-collections-button";
import { SuspendAccountDialog } from "@/components/collections/suspend-account-dialog";
import { ReconnectAccountDialog } from "@/components/collections/reconnect-account-dialog";

const PAGE_SIZE = 10;

function formatLocalDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatLocalDateTime(date: Date) {
  return `${formatLocalDate(date)} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function paginate<T>(items: T[], page: number) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const skip = (currentPage - 1) * PAGE_SIZE;
  return {
    total,
    totalPages,
    currentPage,
    skip,
    rows: items.slice(skip, skip + PAGE_SIZE),
  };
}

export default async function CollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    cq?: string;
    sq?: string;
    cpage?: string;
    spage?: string;
    ran?: string;
    suspended?: string;
    reconnected?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;
  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const canRun = role ? hasPermission(role, "collections.run") : false;
  const canRecord = role ? hasPermission(role, "disconnect.record") : false;

  const cq = (params.cq || "").trim().toLowerCase();
  const sq = (params.sq || "").trim().toLowerCase();
  const cpage = Math.max(1, Number(params.cpage) || 1);
  const spage = Math.max(1, Number(params.spage) || 1);

  const [currency, candidatesRaw, suspendedRaw, overdueCount, recentPenalties, lastRun] =
    await Promise.all([
      getOrgCurrency(),
      listDisconnectCandidates(),
      listSuspendedAccounts(),
      prisma.bill.count({ where: { status: "OVERDUE" } }),
      prisma.bill.findMany({
        where: { penaltyAppliedAt: { not: null }, penaltyCents: { gt: 0 } },
        include: { account: { include: { customer: true } } },
        orderBy: { penaltyAppliedAt: "desc" },
        take: 10,
      }),
      prisma.auditLog.findFirst({
        where: { action: "collections.run" },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  const candidatesFiltered = cq
    ? candidatesRaw.filter(
        (c) =>
          c.accountNo.toLowerCase().includes(cq) ||
          c.customerName.toLowerCase().includes(cq) ||
          c.zoneCode.toLowerCase().includes(cq),
      )
    : candidatesRaw;

  const suspendedFiltered = sq
    ? suspendedRaw.filter(
        (a) =>
          a.accountNo.toLowerCase().includes(sq) ||
          a.customer.name.toLowerCase().includes(sq) ||
          a.zone.code.toLowerCase().includes(sq),
      )
    : suspendedRaw;

  const candidates = paginate(candidatesFiltered, cpage);
  const suspended = paginate(suspendedFiltered, spage);

  function candidatesHref(page: number) {
    const sp = new URLSearchParams();
    if (cq) sp.set("cq", cq);
    if (sq) sp.set("sq", sq);
    if (page > 1) sp.set("cpage", String(page));
    if (spage > 1) sp.set("spage", String(spage));
    const qs = sp.toString();
    return qs ? `/app/collections?${qs}` : "/app/collections";
  }

  function suspendedHref(page: number) {
    const sp = new URLSearchParams();
    if (cq) sp.set("cq", cq);
    if (sq) sp.set("sq", sq);
    if (cpage > 1) sp.set("cpage", String(cpage));
    if (page > 1) sp.set("spage", String(page));
    const qs = sp.toString();
    return qs ? `/app/collections?${qs}` : "/app/collections";
  }

  const meta =
    lastRun?.metadata && typeof lastRun.metadata === "object"
      ? (lastRun.metadata as Record<string, unknown>)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Collections</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Mark overdue bills, apply late penalties, manage disconnection candidates
          </p>
        </div>
        {canRun ? <RunCollectionsButton /> : null}
      </div>

      {params.ran === "1" ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Collections run completed
        </div>
      ) : null}
      {params.suspended === "1" ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Account suspended
        </div>
      ) : null}
      {params.reconnected === "1" ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Account reconnected
        </div>
      ) : null}
      {params.error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {params.error}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Overdue bills
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold tabular-nums">{overdueCount}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Disconnect candidates
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold tabular-nums">
            {candidatesRaw.length}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Suspended
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold tabular-nums">
            {suspendedRaw.length}
          </CardContent>
        </Card>
      </div>

      {lastRun ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Last run: {formatLocalDateTime(lastRun.createdAt)}
          {meta && typeof meta.markedOverdue === "number"
            ? ` · ${meta.markedOverdue} overdue`
            : null}
          {meta && typeof meta.applied === "number" ? ` · ${meta.applied} penalties` : null}
        </p>
      ) : (
        <p className="text-sm text-slate-500 dark:text-slate-400">No collections runs yet</p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Recent penalties</CardTitle>
        </CardHeader>
        <CardContent>
          {recentPenalties.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No penalties applied yet</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Account</th>
                    <th className="pr-3">Customer</th>
                    <th className="pr-3">Invoice</th>
                    <th className="pr-3 text-right">Penalty</th>
                    <th>Applied</th>
                  </tr>
                </thead>
                <tbody>
                  {recentPenalties.map((b) => (
                    <tr
                      key={b.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3">
                        <Link
                          href={`/app/accounts/${b.accountId}`}
                          className="font-medium text-teal-800 hover:underline dark:text-teal-400"
                        >
                          {b.account.accountNo}
                        </Link>
                      </td>
                      <td className="pr-3 text-slate-600 dark:text-slate-300">
                        {b.account.customer.name}
                      </td>
                      <td className="pr-3">{b.invoiceNo ?? "—"}</td>
                      <td className="pr-3 text-right tabular-nums">
                        {formatMoney(b.penaltyCents, currency)}
                      </td>
                      <td className="tabular-nums">
                        {b.penaltyAppliedAt ? formatLocalDate(b.penaltyAppliedAt) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>
            Disconnect candidates
            <span className="ml-2 text-sm font-normal text-slate-500">
              ({candidates.total})
            </span>
          </CardTitle>
          <form className="flex w-full gap-2 sm:w-auto" method="get">
            {sq ? <input type="hidden" name="sq" value={sq} /> : null}
            {spage > 1 ? <input type="hidden" name="spage" value={String(spage)} /> : null}
            <Input
              name="cq"
              defaultValue={params.cq || ""}
              placeholder="Search account, customer, zone…"
              className="sm:w-64"
            />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>
        </CardHeader>
        <CardContent className="space-y-4">
          {candidates.total === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {cq ? "No candidates match your search." : "No accounts match disconnect rules"}
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3">Account</th>
                      <th className="pr-3">Customer</th>
                      <th className="pr-3">Zone</th>
                      <th className="pr-3 text-right">Balance</th>
                      <th className="pr-3 text-right">Days past due</th>
                      <th className="pr-3">Oldest due</th>
                      {canRecord ? <th></th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.rows.map((c) => (
                      <tr
                        key={c.id}
                        className="border-b border-slate-100 dark:border-slate-800"
                      >
                        <td className="py-2.5 pr-3">
                          <Link
                            href={`/app/accounts/${c.id}`}
                            className="font-medium text-teal-800 hover:underline dark:text-teal-400"
                          >
                            {c.accountNo}
                          </Link>
                        </td>
                        <td className="pr-3 text-slate-600 dark:text-slate-300">
                          {c.customerName}
                        </td>
                        <td className="pr-3">{c.zoneCode}</td>
                        <td className="pr-3 text-right tabular-nums font-medium text-amber-800 dark:text-amber-300">
                          {formatMoney(c.balanceCents, currency)}
                        </td>
                        <td className="pr-3 text-right tabular-nums">{c.daysPastDue}</td>
                        <td className="pr-3 tabular-nums">
                          {formatLocalDate(c.oldestDueDate)}
                        </td>
                        {canRecord ? (
                          <td className="py-2 text-right">
                            <SuspendAccountDialog
                              accountId={c.id}
                              accountNo={c.accountNo}
                              customerName={c.customerName}
                            />
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">
                  Page {candidates.currentPage} of {candidates.totalPages}
                  {candidates.total > 0 ? (
                    <span>
                      {" "}
                      · showing {candidates.skip + 1}–
                      {Math.min(candidates.skip + PAGE_SIZE, candidates.total)} of{" "}
                      {candidates.total}
                    </span>
                  ) : null}
                </p>
                <div className="flex gap-2">
                  {candidates.currentPage > 1 ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href={candidatesHref(candidates.currentPage - 1)}>Previous</Link>
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled>
                      Previous
                    </Button>
                  )}
                  {candidates.currentPage < candidates.totalPages ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href={candidatesHref(candidates.currentPage + 1)}>Next</Link>
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled>
                      Next
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>
            Suspended accounts
            <span className="ml-2 text-sm font-normal text-slate-500">
              ({suspended.total})
            </span>
          </CardTitle>
          <form className="flex w-full gap-2 sm:w-auto" method="get">
            {cq ? <input type="hidden" name="cq" value={cq} /> : null}
            {cpage > 1 ? <input type="hidden" name="cpage" value={String(cpage)} /> : null}
            <Input
              name="sq"
              defaultValue={params.sq || ""}
              placeholder="Search account, customer, zone…"
              className="sm:w-64"
            />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>
        </CardHeader>
        <CardContent className="space-y-4">
          {suspended.total === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {sq ? "No suspended accounts match your search." : "No suspended accounts"}
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3">Account</th>
                      <th className="pr-3">Customer</th>
                      <th className="pr-3">Zone</th>
                      <th className="pr-3 text-right">Balance</th>
                      <th className="pr-3">Last event</th>
                      {canRecord ? <th></th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {suspended.rows.map((a) => (
                      <tr
                        key={a.id}
                        className="border-b border-slate-100 dark:border-slate-800"
                      >
                        <td className="py-2.5 pr-3">
                          <Link
                            href={`/app/accounts/${a.id}`}
                            className="font-medium text-teal-800 hover:underline dark:text-teal-400"
                          >
                            {a.accountNo}
                          </Link>
                        </td>
                        <td className="pr-3 text-slate-600 dark:text-slate-300">
                          {a.customer.name}
                        </td>
                        <td className="pr-3">{a.zone.code}</td>
                        <td className="pr-3 text-right tabular-nums">
                          {formatMoney(a.balanceCents, currency)}
                        </td>
                        <td className="pr-3 text-slate-600 dark:text-slate-300">
                          {a.disconnectEvents[0]
                            ? `${a.disconnectEvents[0].type} · ${formatLocalDate(a.disconnectEvents[0].createdAt)}`
                            : "—"}
                        </td>
                        {canRecord ? (
                          <td className="py-2 text-right">
                            <ReconnectAccountDialog
                              accountId={a.id}
                              accountNo={a.accountNo}
                              customerName={a.customer.name}
                            />
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">
                  Page {suspended.currentPage} of {suspended.totalPages}
                  {suspended.total > 0 ? (
                    <span>
                      {" "}
                      · showing {suspended.skip + 1}–
                      {Math.min(suspended.skip + PAGE_SIZE, suspended.total)} of{" "}
                      {suspended.total}
                    </span>
                  ) : null}
                </p>
                <div className="flex gap-2">
                  {suspended.currentPage > 1 ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href={suspendedHref(suspended.currentPage - 1)}>Previous</Link>
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled>
                      Previous
                    </Button>
                  )}
                  {suspended.currentPage < suspended.totalPages ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href={suspendedHref(suspended.currentPage + 1)}>Next</Link>
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled>
                      Next
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
