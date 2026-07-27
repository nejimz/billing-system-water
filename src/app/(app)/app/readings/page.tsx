import { prisma } from "@/lib/db";
import { formatM3 } from "@/lib/utils";
import {
  approveReadingAction,
  createReadingAction,
  importReadingsAction,
} from "@/server/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ReadingsPage() {
  const [meters, readings] = await Promise.all([
    prisma.meter.findMany({
      where: { status: "ACTIVE" },
      include: { connection: { include: { account: true } } },
      orderBy: { serialNo: "asc" },
    }),
    prisma.meterReading.findMany({
      include: { meter: { include: { connection: { include: { account: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Meter readings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Manual entry, CSV/XLSX import, exceptions</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Enter reading</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={createReadingAction} className="grid gap-3">
              <div className="space-y-1">
                <Label>Meter</Label>
                <select name="meterId" required className="h-9 w-full rounded-md border px-2 text-sm">
                  {meters.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.serialNo} — {m.connection.account.accountNo} (last{" "}
                      {m.lastReading.toString()})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Current value</Label>
                <Input name="currentValue" type="number" step="0.001" required />
              </div>
              <div className="space-y-1">
                <Label>Reading date</Label>
                <Input
                  name="readingDate"
                  type="date"
                  required
                  defaultValue={new Date().toISOString().slice(0, 10)}
                />
              </div>
              <div className="space-y-1">
                <Label>Billing period (optional)</Label>
                <Input name="billingPeriod" placeholder="2026-07" />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="estimated" /> Estimated
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="rollover" /> Rollover
              </label>
              <Input name="notes" placeholder="Notes" />
              <Button type="submit">Save reading</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Import CSV / XLSX</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Columns: serialNo, currentValue, readingDate
            </p>
            <form action={importReadingsAction} className="space-y-3">
              <Input name="file" type="file" accept=".csv,.xlsx" required />
              <Button type="submit" variant="secondary">
                Import
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent readings</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Date</th>
                <th>Account / meter</th>
                <th>Prev → Curr</th>
                <th>Consumption</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {readings.map((r) => (
                <tr key={r.id} className="border-b border-slate-100">
                  <td className="py-2">{r.readingDate.toISOString().slice(0, 10)}</td>
                  <td>
                    {r.meter.connection.account.accountNo} / {r.meter.serialNo}
                  </td>
                  <td>
                    {r.previousValue.toString()} → {r.currentValue.toString()}
                  </td>
                  <td>{formatM3(r.consumption.toString())}</td>
                  <td>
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
                      {r.exceptionFlags.length ? ` (${r.exceptionFlags.join(",")})` : ""}
                    </Badge>
                  </td>
                  <td>
                    {r.status === "EXCEPTION" ? (
                      <form action={approveReadingAction}>
                        <input type="hidden" name="readingId" value={r.id} />
                        <Button size="sm" variant="outline" type="submit">
                          Approve
                        </Button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
