import { describe, expect, it } from "vitest";
import {
  calculateBill,
  computeConsumption,
  computeVolumetricCents,
} from "../src/server/domain/tariff-engine";

const residentialTiers = [
  { fromM3: 0, toM3: 10, rateCentsPerM3: 50 },
  { fromM3: 10, toM3: 20, rateCentsPerM3: 80 },
  { fromM3: 20, toM3: null, rateCentsPerM3: 120 },
];

describe("computeConsumption", () => {
  it("computes normal consumption", () => {
    expect(computeConsumption({ previous: 100, current: 125 })).toBe(25);
  });

  it("supports rollover", () => {
    expect(
      computeConsumption({ previous: 999_990, current: 10, rollover: true, meterMax: 1_000_000 }),
    ).toBe(20);
  });

  it("rejects rollback without rollover", () => {
    expect(() => computeConsumption({ previous: 100, current: 90 })).toThrow(/rollover/);
  });
});

describe("computeVolumetricCents", () => {
  it("applies tiers for 25 m³", () => {
    // 10*50 + 10*80 + 5*120 = 500 + 800 + 600 = 1900
    const { cents } = computeVolumetricCents(25, residentialTiers);
    expect(cents).toBe(1900);
  });

  it("handles zero consumption", () => {
    const { cents, lines } = computeVolumetricCents(0, residentialTiers);
    expect(cents).toBe(0);
    expect(lines).toHaveLength(0);
  });
});

describe("calculateBill", () => {
  it("matches sample residential bill", () => {
    // 25 m³ → 1900 volumetric + 200 fixed = 2100 taxable
    // tax 18% = 378; current = 2478
    const result = calculateBill({
      consumptionM3: 25,
      fixedChargeCents: 200,
      tiers: residentialTiers,
      taxRateBps: 1800,
      previousBalanceCents: 0,
    });
    expect(result.volumetricCents).toBe(1900);
    expect(result.fixedChargeCents).toBe(200);
    expect(result.taxCents).toBe(378);
    expect(result.totalCents).toBe(2478);
  });

  it("includes arrears and credits", () => {
    const result = calculateBill({
      consumptionM3: 5,
      fixedChargeCents: 200,
      tiers: residentialTiers,
      taxRateBps: 0,
      previousBalanceCents: 1000,
      creditCents: 100,
    });
    // vol 5*50=250 + fixed 200 = 450 + arrears 1000 - credit 100 = 1350
    expect(result.totalCents).toBe(1350);
  });
});
