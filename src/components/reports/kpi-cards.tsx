import { formatMoney } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function KpiCards({
  billedCents,
  collectedCents,
  collectionRatePct,
  openArCents,
  exceptionReadings,
  currency,
}: {
  billedCents: number;
  collectedCents: number;
  collectionRatePct: number;
  openArCents: number;
  exceptionReadings: number;
  currency: string;
}) {
  const cards = [
    { label: "Billed", value: formatMoney(billedCents, currency) },
    { label: "Collected", value: formatMoney(collectedCents, currency) },
    { label: "Collection rate", value: `${collectionRatePct}%` },
    { label: "Outstanding balances", value: formatMoney(openArCents, currency) },
    { label: "Exception readings", value: String(exceptionReadings) },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((c) => (
        <Card key={c.label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {c.label}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{c.value}</CardContent>
        </Card>
      ))}
    </div>
  );
}
