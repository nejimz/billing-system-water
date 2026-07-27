import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import {
  listDisconnectCandidates,
  listSuspendedAccounts,
} from "@/server/domain/collections";
import {
  recordDisconnectAction,
  recordReconnectAction,
  runCollectionsAction,
} from "@/server/actions";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import type { Role } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function CollectionsPage() {
  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const canRun = role ? hasPermission(role, "collections.run") : false;
  const canRecord = role ? hasPermission(role, "disconnect.record") : false;

  const [currency, candidates, suspended, overdueCount, recentPenalties, lastRun] =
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Collections</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Mark overdue bills, apply late penalties, manage disconnection candidates
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">
              Overdue bills
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{overdueCount}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">
              Disconnect candidates
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{candidates.length}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-500 dark:text-slate-400">
              Suspended
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{suspended.length}</CardContent>
        </Card>
      </div>

      {canRun ? (
        <Card>
          <CardHeader>
            <CardTitle>Run collections</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-4">
            <form action={runCollectionsAction}>
              <Button type="submit">Mark overdue &amp; apply penalties</Button>
            </form>
            {lastRun ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Last run: {lastRun.createdAt.toISOString().slice(0, 19).replace("T", " ")} UTC
                {lastRun.metadata && typeof lastRun.metadata === "object"
                  ? ` · ${JSON.stringify(lastRun.metadata)}`
                  : null}
              </p>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">No runs yet</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Recent penalties</CardTitle>
        </CardHeader>
        <CardContent>
          {recentPenalties.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No penalties applied yet</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2">Account</th>
                  <th>Invoice</th>
                  <th>Penalty</th>
                  <th>Applied</th>
                </tr>
              </thead>
              <tbody>
                {recentPenalties.map((b) => (
                  <tr key={b.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2">
                      <Link
                        href={`/app/accounts/${b.accountId}`}
                        className="text-sky-600 hover:underline dark:text-sky-400"
                      >
                        {b.account.accountNo}
                      </Link>
                      <span className="text-slate-500"> · {b.account.customer.name}</span>
                    </td>
                    <td>{b.invoiceNo ?? "—"}</td>
                    <td>{formatMoney(b.penaltyCents, currency)}</td>
                    <td>{b.penaltyAppliedAt?.toISOString().slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Disconnect candidates</CardTitle>
        </CardHeader>
        <CardContent>
          {candidates.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No accounts match disconnect rules
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2">Account</th>
                  <th>Zone</th>
                  <th>Balance</th>
                  <th>Days past due</th>
                  <th>Oldest due</th>
                  {canRecord ? <th></th> : null}
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => (
                  <tr key={c.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2">
                      <Link
                        href={`/app/accounts/${c.id}`}
                        className="text-sky-600 hover:underline dark:text-sky-400"
                      >
                        {c.accountNo}
                      </Link>
                      <span className="text-slate-500"> · {c.customerName}</span>
                    </td>
                    <td>{c.zoneCode}</td>
                    <td>{formatMoney(c.balanceCents, currency)}</td>
                    <td>{c.daysPastDue}</td>
                    <td>{c.oldestDueDate.toISOString().slice(0, 10)}</td>
                    {canRecord ? (
                      <td className="py-2">
                        <form action={recordDisconnectAction} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="accountId" value={c.id} />
                          <div className="space-y-0.5">
                            <Label className="text-xs">Fee</Label>
                            <Input
                              name="fee"
                              type="number"
                              step="0.01"
                              defaultValue="0"
                              className="h-8 w-20"
                            />
                          </div>
                          <div className="space-y-0.5">
                            <Label className="text-xs">Reason</Label>
                            <Input
                              name="reason"
                              defaultValue="Overdue disconnection"
                              className="h-8 w-40"
                            />
                          </div>
                          <Button type="submit" variant="outline" className="h-8">
                            Suspend
                          </Button>
                        </form>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Suspended accounts</CardTitle>
        </CardHeader>
        <CardContent>
          {suspended.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No suspended accounts</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2">Account</th>
                  <th>Zone</th>
                  <th>Balance</th>
                  <th>Last event</th>
                  {canRecord ? <th></th> : null}
                </tr>
              </thead>
              <tbody>
                {suspended.map((a) => (
                  <tr key={a.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2">
                      <Link
                        href={`/app/accounts/${a.id}`}
                        className="text-sky-600 hover:underline dark:text-sky-400"
                      >
                        {a.accountNo}
                      </Link>
                      <span className="text-slate-500"> · {a.customer.name}</span>
                    </td>
                    <td>{a.zone.code}</td>
                    <td>{formatMoney(a.balanceCents, currency)}</td>
                    <td>
                      {a.disconnectEvents[0]
                        ? `${a.disconnectEvents[0].type} · ${a.disconnectEvents[0].createdAt.toISOString().slice(0, 10)}`
                        : "—"}
                    </td>
                    {canRecord ? (
                      <td className="py-2">
                        <form action={recordReconnectAction} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="accountId" value={a.id} />
                          <div className="space-y-0.5">
                            <Label className="text-xs">Fee</Label>
                            <Input
                              name="fee"
                              type="number"
                              step="0.01"
                              defaultValue="0"
                              className="h-8 w-20"
                            />
                          </div>
                          <div className="space-y-0.5">
                            <Label className="text-xs">Reason</Label>
                            <Input
                              name="reason"
                              defaultValue="Service reconnection"
                              className="h-8 w-40"
                            />
                          </div>
                          <Button type="submit" className="h-8">
                            Reconnect
                          </Button>
                        </form>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
