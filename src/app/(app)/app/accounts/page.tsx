import Link from "next/link";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatMoney, cn } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CreateAccountDialog } from "@/components/accounts/create-account-dialog";

const PAGE_SIZE = 20;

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

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; created?: string; error?: string }>;
}) {
  const params = await searchParams;
  const q = (params.q || "").trim();
  const requestedPage = Math.max(1, Number(params.page) || 1);

  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const canManage = role ? hasPermission(role, "accounts.manage") : false;

  const where = q
    ? {
        OR: [
          { accountNo: { contains: q, mode: "insensitive" as const } },
          { serviceAddress: { contains: q, mode: "insensitive" as const } },
          { customer: { name: { contains: q, mode: "insensitive" as const } } },
          { customer: { phone: { contains: q, mode: "insensitive" as const } } },
          {
            connections: {
              some: {
                meters: { some: { serialNo: { contains: q, mode: "insensitive" as const } } },
              },
            },
          },
        ],
      }
    : {};

  const [currency, zones, tariffs, total] = await Promise.all([
    getOrgCurrency(),
    canManage
      ? prisma.zone.findMany({ where: { active: true }, orderBy: { code: "asc" } })
      : Promise.resolve([]),
    canManage
      ? prisma.tariffPlan.findMany({ where: { active: true }, orderBy: { code: "asc" } })
      : Promise.resolve([]),
    prisma.account.count({ where }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const skip = (currentPage - 1) * PAGE_SIZE;

  const accounts = await prisma.account.findMany({
    where,
    include: { customer: true, zone: true },
    orderBy: { accountNo: "asc" },
    skip,
    take: PAGE_SIZE,
  });

  function hrefFor(nextPage: number) {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (nextPage > 1) sp.set("page", String(nextPage));
    const qs = sp.toString();
    return qs ? `/app/accounts?${qs}` : "/app/accounts";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Accounts</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Billing accounts and balances</p>
        </div>
        {canManage ? (
          <CreateAccountDialog
            zones={zones.map((z) => ({ id: z.id, code: z.code, name: z.name }))}
            tariffs={tariffs.map((t) => ({ id: t.id, code: t.code }))}
          />
        ) : null}
      </div>

      {params.created === "1" ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Account added
        </div>
      ) : null}
      {params.error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {params.error}
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>
            Accounts
            <span className="ml-2 text-sm font-normal text-slate-500">({total})</span>
          </CardTitle>
          <form className="flex w-full gap-2 sm:w-auto" method="get">
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search account, meter, name, phone…"
              className="sm:w-72"
            />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Account</th>
                  <th className="pr-3">Customer</th>
                  <th className="pr-3">Zone</th>
                  <th className="pr-3">Class</th>
                  <th className="pr-3">Status</th>
                  <th className="text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {accounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-slate-500">
                      {q
                        ? "No accounts match your search."
                        : "No accounts yet — create the first one."}
                    </td>
                  </tr>
                ) : (
                  accounts.map((a) => (
                    <tr
                      key={a.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3">
                        <Link
                          className="font-medium text-teal-800 hover:underline dark:text-teal-400"
                          href={`/app/accounts/${a.id}`}
                        >
                          {a.accountNo}
                        </Link>
                      </td>
                      <td className="pr-3 text-slate-700 dark:text-slate-200">
                        {a.customer.name}
                      </td>
                      <td className="pr-3">{a.zone.code}</td>
                      <td className="pr-3 text-slate-600 dark:text-slate-300">
                        {classLabel(a.customerClass)}
                      </td>
                      <td className="pr-3">
                        <Badge variant={a.status === "ACTIVE" ? "success" : "muted"}>
                          {a.status}
                        </Badge>
                      </td>
                      <td
                        className={cn(
                          "text-right tabular-nums",
                          a.balanceCents > 0
                            ? "font-medium text-amber-800 dark:text-amber-300"
                            : "text-slate-700 dark:text-slate-200",
                        )}
                      >
                        {formatMoney(a.balanceCents, currency)}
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
