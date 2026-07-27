import { prisma } from "@/lib/db";
import { createZoneAction, updateSettingsAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CURRENCY_OPTIONS } from "@/lib/utils";

export default async function SettingsPage() {
  const [settings, zones] = await Promise.all([
    prisma.orgSettings.findFirst(),
    prisma.zone.findMany({ orderBy: { code: "asc" } }),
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
              <div>
                <Button type="submit">Save</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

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
