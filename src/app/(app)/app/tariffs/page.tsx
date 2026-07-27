import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/utils";
import { getOrgCurrency } from "@/lib/org";
import { createTariffAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function TariffsPage() {
  const [currency, plans] = await Promise.all([
    getOrgCurrency(),
    prisma.tariffPlan.findMany({
      include: {
        versions: {
          where: { active: true },
          orderBy: { effectiveFrom: "desc" },
          take: 1,
          include: { tiers: { orderBy: { sortOrder: "asc" } } },
        },
      },
      orderBy: { code: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tariffs</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Effective-dated plans and tiers</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New tariff plan (v1)</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createTariffAction} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="space-y-1">
                <Label>Code</Label>
                <Input name="code" required />
              </div>
              <div className="space-y-1">
                <Label>Name</Label>
                <Input name="name" required />
              </div>
              <div className="space-y-1">
                <Label>Class</Label>
                <select name="customerClass" className="h-9 w-full rounded-md border px-2 text-sm">
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="COMMERCIAL">Commercial</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Fixed charge</Label>
                <Input name="fixedCharge" type="number" step="0.01" defaultValue="2.00" />
              </div>
              <div className="space-y-1">
                <Label>Effective from</Label>
                <Input
                  name="effectiveFrom"
                  type="date"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Tiers (from / to blank=open / rate)</Label>
              {[0, 1, 2].map((i) => (
                <div key={i} className="grid grid-cols-3 gap-2">
                  <Input name="tierFrom" type="number" step="0.001" placeholder="from" defaultValue={i === 0 ? 0 : i === 1 ? 10 : 20} />
                  <Input name="tierTo" type="number" step="0.001" placeholder="to (blank = +)" defaultValue={i === 0 ? 10 : i === 1 ? 20 : ""} />
                  <Input name="tierRate" type="number" step="0.01" placeholder="rate" defaultValue={i === 0 ? 0.5 : i === 1 ? 0.8 : 1.2} />
                </div>
              ))}
            </div>
            <Button type="submit">Create tariff</Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4">
        {plans.map((p) => {
          const v = p.versions[0];
          return (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle>
                  {p.code} — {p.name}{" "}
                  <span className="text-sm font-normal text-slate-500 dark:text-slate-400">{p.customerClass}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                {v ? (
                  <>
                    <div className="mb-2">
                      Fixed: {formatMoney(v.fixedChargeCents, currency)} · Effective{" "}
                      {v.effectiveFrom.toISOString().slice(0, 10)}
                    </div>
                    <ul className="space-y-1">
                      {v.tiers.map((t) => (
                        <li key={t.id}>
                          {t.fromM3.toString()}
                          {t.toM3 ? `–${t.toM3.toString()}` : "+"} m³ @{" "}
                          {formatMoney(t.rateCentsPerM3, currency)}/m³
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <div>No active version</div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
