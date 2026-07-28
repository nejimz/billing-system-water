"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Label } from "@/components/ui/label";

type ZoneOption = { id: string; code: string; name: string };

export function ReportsFilters({
  period,
  zoneId,
  zones,
  eodDate,
}: {
  period: string;
  zoneId: string;
  zones: ZoneOption[];
  eodDate: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function update(key: string, value: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="space-y-1">
        <Label htmlFor="period">Period</Label>
        <select
          id="period"
          className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900"
          value={period}
          onChange={(e) => update("period", e.target.value)}
        >
          <option value="this_month">This month</option>
          <option value="last_3_months">Last 3 months</option>
          <option value="ytd">Year to date</option>
        </select>
      </div>
      <div className="space-y-1">
        <Label htmlFor="zone">Zone</Label>
        <select
          id="zone"
          className="h-9 min-w-40 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900"
          value={zoneId}
          onChange={(e) => update("zone", e.target.value)}
        >
          <option value="">All zones</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.code} — {z.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <Label htmlFor="eodDate">EOD date</Label>
        <input
          id="eodDate"
          type="date"
          className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900"
          value={eodDate}
          onChange={(e) => update("eodDate", e.target.value)}
        />
      </div>
    </div>
  );
}
