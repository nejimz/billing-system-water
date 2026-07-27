import { prisma } from "@/lib/db";
import { formatM3 } from "@/lib/utils";
import { createMeterAction, replaceMeterAction } from "@/server/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function MetersPage() {
  const [connections, meters] = await Promise.all([
    prisma.connection.findMany({
      include: { account: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.meter.findMany({
      include: { connection: { include: { account: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Meters</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Meter registry and replacement</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Register meter</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createMeterAction} className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label>Serial no</Label>
              <Input name="serialNo" required />
            </div>
            <div className="space-y-1">
              <Label>Connection / account</Label>
              <select name="connectionId" required className="h-9 w-full rounded-md border px-2 text-sm">
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.account.accountNo} — {c.label ?? "Connection"}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Initial reading</Label>
              <Input name="initialReading" type="number" step="0.001" defaultValue="0" />
            </div>
            <div>
              <Button type="submit">Create</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Replace meter</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={replaceMeterAction} className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1">
              <Label>Old meter</Label>
              <select name="oldMeterId" required className="h-9 w-full rounded-md border px-2 text-sm">
                {meters
                  .filter((m) => m.status === "ACTIVE")
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.serialNo} ({m.connection.account.accountNo})
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Closing reading</Label>
              <Input name="closingReading" type="number" step="0.001" required />
            </div>
            <div className="space-y-1">
              <Label>New serial</Label>
              <Input name="newSerialNo" required />
            </div>
            <div className="space-y-1">
              <Label>Opening reading</Label>
              <Input name="openingReading" type="number" step="0.001" defaultValue="0" />
            </div>
            <div>
              <Button type="submit">Replace</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All meters</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Serial</th>
                <th>Account</th>
                <th>Last reading</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {meters.map((m) => (
                <tr key={m.id} className="border-b border-slate-100">
                  <td className="py-2 font-medium">{m.serialNo}</td>
                  <td>{m.connection.account.accountNo}</td>
                  <td>{formatM3(m.lastReading.toString())}</td>
                  <td>
                    <Badge variant={m.status === "ACTIVE" ? "success" : "muted"}>{m.status}</Badge>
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
