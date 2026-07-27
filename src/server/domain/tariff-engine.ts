export type TariffTierInput = {
  fromM3: number;
  toM3: number | null;
  rateCentsPerM3: number;
};

export type BillCalcInput = {
  consumptionM3: number;
  fixedChargeCents: number;
  tiers: TariffTierInput[];
  taxRateBps: number; // basis points, 1800 = 18%
  previousBalanceCents?: number;
  creditCents?: number;
};

export type BillLine = {
  code: string;
  description: string;
  quantity?: number;
  unitCents?: number;
  amountCents: number;
};

export type BillCalcResult = {
  lines: BillLine[];
  volumetricCents: number;
  fixedChargeCents: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  currentChargesCents: number;
  previousBalanceCents: number;
  creditCents: number;
};

/** Half-up rounding to integer cents. */
export function roundHalfUp(value: number): number {
  return Math.round(value);
}

export function computeVolumetricCents(
  consumptionM3: number,
  tiers: TariffTierInput[],
): { cents: number; lines: BillLine[] } {
  if (consumptionM3 < 0) {
    throw new Error("Consumption cannot be negative");
  }

  const sorted = [...tiers].sort((a, b) => a.fromM3 - b.fromM3);
  let remaining = consumptionM3;
  let cents = 0;
  const lines: BillLine[] = [];

  for (const tier of sorted) {
    if (remaining <= 0) break;
    const upper = tier.toM3 ?? Number.POSITIVE_INFINITY;
    const width = upper - tier.fromM3;
    if (width <= 0) continue;

    const qty = Math.min(remaining, width);
    if (qty <= 0) continue;

    const amount = roundHalfUp(qty * tier.rateCentsPerM3);
    cents += amount;
    remaining -= qty;
    const toLabel = tier.toM3 === null ? "+" : `-${tier.toM3}`;
    lines.push({
      code: "VOL",
      description: `Volumetric ${tier.fromM3}${toLabel} m³ @ ${(tier.rateCentsPerM3 / 100).toFixed(2)}/m³`,
      quantity: Number(qty.toFixed(3)),
      unitCents: tier.rateCentsPerM3,
      amountCents: amount,
    });
  }

  if (remaining > 0.0001) {
    throw new Error("Tariff tiers do not cover full consumption");
  }

  return { cents, lines };
}

export function calculateBill(input: BillCalcInput): BillCalcResult {
  const { cents: volumetricCents, lines: volLines } = computeVolumetricCents(
    input.consumptionM3,
    input.tiers,
  );

  const lines: BillLine[] = [...volLines];

  if (input.fixedChargeCents !== 0) {
    lines.push({
      code: "FIXED",
      description: "Fixed monthly charge",
      amountCents: input.fixedChargeCents,
    });
  }

  const fixedChargeCents = input.fixedChargeCents;
  const taxable = volumetricCents + fixedChargeCents;
  const taxCents = roundHalfUp((taxable * input.taxRateBps) / 10000);

  if (taxCents !== 0) {
    lines.push({
      code: "TAX",
      description: `Tax (${(input.taxRateBps / 100).toFixed(2)}%)`,
      amountCents: taxCents,
    });
  }

  const currentChargesCents = taxable + taxCents;
  const previousBalanceCents = input.previousBalanceCents ?? 0;
  const creditCents = input.creditCents ?? 0;

  if (previousBalanceCents !== 0) {
    lines.push({
      code: "ARREARS",
      description: "Previous balance / arrears",
      amountCents: previousBalanceCents,
    });
  }

  if (creditCents !== 0) {
    lines.push({
      code: "CREDIT",
      description: "Credits applied",
      amountCents: -Math.abs(creditCents),
    });
  }

  const subtotalCents = taxable;
  const totalCents = currentChargesCents + previousBalanceCents - Math.abs(creditCents);

  return {
    lines,
    volumetricCents,
    fixedChargeCents,
    subtotalCents,
    taxCents,
    totalCents,
    currentChargesCents,
    previousBalanceCents,
    creditCents: Math.abs(creditCents),
  };
}

export function computeConsumption(params: {
  previous: number;
  current: number;
  rollover?: boolean;
  meterMax?: number;
}): number {
  const { previous, current, rollover = false, meterMax = 1_000_000 } = params;
  if (current >= previous) return Number((current - previous).toFixed(3));
  if (rollover) return Number((meterMax - previous + current).toFixed(3));
  throw new Error("Current reading is less than previous; mark rollover or replacement");
}
