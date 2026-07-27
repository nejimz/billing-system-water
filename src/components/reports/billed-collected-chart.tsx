"use client";

import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART } from "./chart-theme";

export function BilledCollectedChart({
  data,
}: {
  data: { month: string; billed: number; collected: number }[];
}) {
  const empty = data.every((d) => d.billed === 0 && d.collected === 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Billed vs collected</CardTitle>
        <p className="text-sm text-slate-500 dark:text-slate-400">Monthly issued bills and posted payments</p>
      </CardHeader>
      <CardContent className="h-72">
        {empty ? (
          <EmptyState />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} opacity={0.35} />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(value) =>
                  typeof value === "number"
                    ? value.toLocaleString(undefined, { style: "currency", currency: "USD" })
                    : value
                }
              />
              <Legend />
              <Bar dataKey="billed" name="Billed" fill={CHART.teal} radius={[4, 4, 0, 0]} />
              <Line
                type="monotone"
                dataKey="collected"
                name="Collected"
                stroke={CHART.amber}
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
      No billing or collection data for this period
    </div>
  );
}
