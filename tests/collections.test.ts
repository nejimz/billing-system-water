import { describe, expect, it } from "vitest";
import {
  calcLatePenalty,
  openBillStatusAfterVoid,
} from "../src/server/domain/collections";

describe("calcLatePenalty", () => {
  const base = {
    penaltyEnabled: true,
    penaltyRateBps: 200,
    penaltyFixedCents: 0,
    penaltyGraceDays: 0,
  };

  it("applies 2% of unpaid", () => {
    expect(calcLatePenalty(10_000, base)).toBe(200);
  });

  it("adds fixed fee", () => {
    expect(
      calcLatePenalty(10_000, { ...base, penaltyFixedCents: 50 }),
    ).toBe(250);
  });

  it("returns 0 when disabled", () => {
    expect(calcLatePenalty(10_000, { ...base, penaltyEnabled: false })).toBe(0);
  });

  it("returns 0 for zero unpaid", () => {
    expect(calcLatePenalty(0, base)).toBe(0);
  });

  it("rounds half-up style via Math.round", () => {
    // 333 * 200 / 10000 = 6.66 → 7
    expect(calcLatePenalty(333, base)).toBe(7);
  });
});

describe("openBillStatusAfterVoid", () => {
  const past = new Date("2020-01-01");
  const future = new Date("2099-01-01");
  const now = new Date("2026-07-01");

  it("restores OVERDUE when unpaid and past due", () => {
    expect(openBillStatusAfterVoid(0, 1000, past, now)).toBe("OVERDUE");
  });

  it("restores ISSUED when unpaid and not past due", () => {
    expect(openBillStatusAfterVoid(0, 1000, future, now)).toBe("ISSUED");
  });

  it("keeps PARTIALLY_PAID when not past due", () => {
    expect(openBillStatusAfterVoid(100, 1000, future, now)).toBe("PARTIALLY_PAID");
  });

  it("uses OVERDUE for partial unpaid past due", () => {
    expect(openBillStatusAfterVoid(100, 1000, past, now)).toBe("OVERDUE");
  });

  it("returns PAID when fully paid", () => {
    expect(openBillStatusAfterVoid(1000, 1000, past, now)).toBe("PAID");
  });
});
