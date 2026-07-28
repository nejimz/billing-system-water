import { prisma } from "@/lib/db";
import {
  createTerminalAction,
  createZoneAction,
  updateSettingsAction,
  updateTerminalAction,
} from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CURRENCY_OPTIONS } from "@/lib/utils";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const [settings, zones, terminals] = await Promise.all([
    prisma.orgSettings.findFirst(),
    prisma.zone.findMany({ orderBy: { code: "asc" } }),
    prisma.terminal.findMany({ orderBy: { code: "asc" } }),
  ]);

  const currency = settings?.currency?.toUpperCase() || "PHP";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Organization config and zones — currency applies across the app
        </p>
      </div>
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      ) : null}

      {settings ? (
        <Card>
          <CardHeader>
            <CardTitle>Organization</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={updateSettingsAction} className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label>Org name</Label>
                <Input name="orgName" defaultValue={settings.orgName} />
              </div>
              <div className="space-y-1">
                <Label>Currency</Label>
                <select
                  name="currency"
                  defaultValue={currency}
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                  {!CURRENCY_OPTIONS.some((c) => c.code === currency) ? (
                    <option value={currency}>{currency}</option>
                  ) : null}
                </select>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Used for bills, payments, reports, and PDFs
                </p>
              </div>
              <div className="space-y-1">
                <Label>Tax rate %</Label>
                <Input
                  name="taxRate"
                  type="number"
                  step="0.01"
                  defaultValue={(settings.taxRateBps / 100).toFixed(2)}
                />
              </div>
              <div className="space-y-1">
                <Label>Due days</Label>
                <Input name="dueDays" type="number" defaultValue={settings.dueDays} />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-base">Late payment penalty</Label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  One-time fee after due date + grace: % of unpaid + optional fixed amount
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="penaltyEnabled"
                  value="1"
                  defaultChecked={settings.penaltyEnabled}
                  className="h-4 w-4"
                />
                <Label>Enable late penalties</Label>
              </div>
              <div className="space-y-1">
                <Label>Penalty rate %</Label>
                <Input
                  name="penaltyRate"
                  type="number"
                  step="0.01"
                  defaultValue={(settings.penaltyRateBps / 100).toFixed(2)}
                />
              </div>
              <div className="space-y-1">
                <Label>Penalty fixed amount</Label>
                <Input
                  name="penaltyFixed"
                  type="number"
                  step="0.01"
                  defaultValue={(settings.penaltyFixedCents / 100).toFixed(2)}
                />
              </div>
              <div className="space-y-1">
                <Label>Penalty grace days</Label>
                <Input
                  name="penaltyGraceDays"
                  type="number"
                  defaultValue={settings.penaltyGraceDays}
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-base">Disconnection</Label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Accounts past these thresholds appear on the Collections disconnect list
                </p>
              </div>
              <div className="space-y-1">
                <Label>Days past due for disconnect</Label>
                <Input
                  name="disconnectDaysPastDue"
                  type="number"
                  defaultValue={settings.disconnectDaysPastDue}
                />
              </div>
              <div className="space-y-1">
                <Label>Min balance for disconnect</Label>
                <Input
                  name="disconnectMinBalance"
                  type="number"
                  step="0.01"
                  defaultValue={(settings.disconnectMinBalanceCents / 100).toFixed(2)}
                />
              </div>
              <div>
                <Button type="submit">Save</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Payment terminals</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cashiers pick a terminal on the Payment desk. Deactivate to hide from the picker.
          </p>
          <form action={createTerminalAction} className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label>Code</Label>
              <Input name="code" placeholder="W4" required />
            </div>
            <div className="space-y-1">
              <Label>Name</Label>
              <Input name="name" placeholder="Window 4" required />
            </div>
            <div className="flex items-end">
              <Button type="submit">Add terminal</Button>
            </div>
          </form>
          <ul className="space-y-2 text-sm">
            {terminals.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 dark:border-slate-800"
              >
                <div>
                  <span className="font-medium">{t.code}</span> — {t.name}{" "}
                  <Badge variant={t.active ? "success" : "muted"}>
                    {t.active ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <form action={updateTerminalAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="terminalId" value={t.id} />
                  <Input name="name" defaultValue={t.name} className="h-8 w-40" />
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" name="active" value="1" defaultChecked={t.active} />
                    Active
                  </label>
                  <Button type="submit" size="sm" variant="outline">
                    Save
                  </Button>
                </form>
              </li>
            ))}
            {terminals.length === 0 ? (
              <li className="text-slate-500">No terminals yet — add Window 1 to get started.</li>
            ) : null}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Zones</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form action={createZoneAction} className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label>Code</Label>
              <Input name="code" required />
            </div>
            <div className="space-y-1">
              <Label>Name</Label>
              <Input name="name" required />
            </div>
            <div className="flex items-end">
              <Button type="submit">Add zone</Button>
            </div>
          </form>
          <ul className="text-sm">
            {zones.map((z) => (
              <li key={z.id} className="border-b py-2">
                <span className="font-medium">{z.code}</span> — {z.name}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
