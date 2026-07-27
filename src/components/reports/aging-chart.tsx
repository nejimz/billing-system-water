"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART } from "./chart-theme";

export function AgingChart({ data }: { data: { bucket: string; amount: number }[] }) {
  const empty = data.every((d) => d.amount === 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Receivables aging</CardTitle>
        <p className="text-sm text-slate-500 dark:text-slate-400">Unpaid bill balances by days past due</p>
      </CardHeader>
      <CardContent className="h-72">
        {empty ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
            No open receivables
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} opacity={0.35} />
              <XAxis type="number" tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="bucket" width={56} tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(value) =>
                  typeof value === "number"
                    ? value.toLocaleString(undefined, { style: "currency", currency: "USD" })
                    : value
                }
              />
              <Bar dataKey="amount" name="Amount" fill={CHART.rose} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
