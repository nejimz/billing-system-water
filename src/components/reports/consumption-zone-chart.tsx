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

export function ConsumptionZoneChart({
  data,
}: {
  data: { zone: string; m3: number }[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Consumption by zone</CardTitle>
        <p className="text-sm text-slate-500 dark:text-slate-400">Approved readings in selected period (m³)</p>
      </CardHeader>
      <CardContent className="h-72">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
            No approved consumption in this period
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} opacity={0.35} />
              <XAxis dataKey="zone" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(value) =>
                  typeof value === "number" ? `${value.toFixed(3)} m³` : value
                }
              />
              <Bar dataKey="m3" name="m³" fill={CHART.indigo} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
