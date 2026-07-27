import { prisma } from "@/lib/db";

const DEFAULT_CURRENCY = "PHP";

export async function getOrgCurrency(): Promise<string> {
  const settings = await prisma.orgSettings.findFirst({
    select: { currency: true },
  });
  const code = settings?.currency?.trim().toUpperCase();
  return code && /^[A-Z]{3}$/.test(code) ? code : DEFAULT_CURRENCY;
}

export async function getOrgSettings() {
  const settings = await prisma.orgSettings.findFirst();
  if (!settings) {
    return {
      currency: DEFAULT_CURRENCY,
      orgName: "Water Utility",
      taxRateBps: 1800,
      dueDays: 15,
      penaltyEnabled: true,
      penaltyRateBps: 200,
      penaltyFixedCents: 0,
      penaltyGraceDays: 0,
      disconnectDaysPastDue: 60,
      disconnectMinBalanceCents: 0,
    };
  }
  return {
    ...settings,
    currency: settings.currency?.trim().toUpperCase() || DEFAULT_CURRENCY,
  };
}
