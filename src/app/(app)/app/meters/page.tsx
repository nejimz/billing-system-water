import Link from "next/link";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatM3 } from "@/lib/utils";
import { auth } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RegisterMeterDialog } from "@/components/meters/register-meter-dialog";
import { ReplaceMeterDialog } from "@/components/meters/replace-meter-dialog";

const PAGE_SIZE = 20;

export default async function MetersPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    q?: string;
    created?: string;
    replaced?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;
  const q = (params.q || "").trim();
  const requestedPage = Math.max(1, Number(params.page) || 1);

  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const canRegister = role ? hasPermission(role, "meters.manage") : false;
  const canReplace = role ? hasPermission(role, "meters.replace") : false;

  const where = q
    ? {
        OR: [
          { serialNo: { contains: q, mode: "insensitive" as const } },
          {
            connection: {
              account: { accountNo: { contains: q, mode: "insensitive" as const } },
            },
          },
          {
            connection: {
              account: {
                customer: { name: { contains: q, mode: "insensitive" as const } },
              },
            },
          },
        ],
      }
    : {};

  const total = await prisma.meter.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const skip = (currentPage - 1) * PAGE_SIZE;

  const meters = await prisma.meter.findMany({
    where,
    include: {
      connection: { include: { account: { include: { customer: true } } } },
    },
    orderBy: { createdAt: "desc" },
    skip,
    take: PAGE_SIZE,
  });

  function hrefFor(nextPage: number) {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (nextPage > 1) sp.set("page", String(nextPage));
    const qs = sp.toString();
    return qs ? `/app/meters?${qs}` : "/app/meters";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Meters</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Meter registry and replacement
          </p>
        </div>
        {canRegister || canReplace ? (
          <div className="flex flex-wrap gap-2">
            {canReplace ? <ReplaceMeterDialog /> : null}
            {canRegister ? <RegisterMeterDialog /> : null}
          </div>
        ) : null}
      </div>

      {params.created === "1" ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Meter registered
        </div>
      ) : null}
      {params.replaced === "1" ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Meter replaced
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
            All meters
            <span className="ml-2 text-sm font-normal text-slate-500">({total})</span>
          </CardTitle>
          <form className="flex w-full gap-2 sm:w-auto" method="get">
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search serial, account, customer…"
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
                  <th className="py-2 pr-3">Serial</th>
                  <th className="pr-3">Account</th>
                  <th className="pr-3">Customer</th>
                  <th className="pr-3">Last reading</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {meters.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-slate-500">
                      {q
                        ? "No meters match your search."
                        : "No meters yet — register the first one."}
                    </td>
                  </tr>
                ) : (
                  meters.map((m) => (
                    <tr
                      key={m.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                        {m.serialNo}
                      </td>
                      <td className="pr-3">
                        <Link
                          className="text-teal-800 hover:underline dark:text-teal-400"
                          href={`/app/accounts/${m.connection.account.id}`}
                        >
                          {m.connection.account.accountNo}
                        </Link>
                      </td>
                      <td className="pr-3 text-slate-600 dark:text-slate-300">
                        {m.connection.account.customer.name}
                      </td>
                      <td className="pr-3 tabular-nums">
                        {formatM3(m.lastReading.toString())}
                      </td>
                      <td>
                        <Badge variant={m.status === "ACTIVE" ? "success" : "muted"}>
                          {m.status}
                        </Badge>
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
