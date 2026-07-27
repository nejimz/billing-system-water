import { prisma } from "@/lib/db";
import { computeConsumption } from "./tariff-engine";
import { writeAudit } from "@/server/auth/audit";
import { Decimal } from "@prisma/client/runtime/library";

function toNum(v: Decimal | number | string) {
  return typeof v === "number" ? v : Number(v);
}

export async function createReading(params: {
  meterId: string;
  currentValue: number;
  readingDate: Date;
  estimated?: boolean;
  rollover?: boolean;
  notes?: string;
  enteredById?: string;
  billingPeriod?: string;
  spikeMultiplier?: number;
}) {
  const meter = await prisma.meter.findUniqueOrThrow({
    where: { id: params.meterId },
    include: { connection: { include: { account: true } } },
  });

  if (meter.status !== "ACTIVE") {
    throw new Error("Meter is not active");
  }

  const previous = toNum(meter.lastReading);
  const consumption = computeConsumption({
    previous,
    current: params.currentValue,
    rollover: params.rollover,
  });

  const flags: string[] = [];
  if (consumption === 0 && !params.estimated) flags.push("ZERO");
  if (params.currentValue < previous && !params.rollover) flags.push("ROLLBACK");

  const prior = await prisma.meterReading.findFirst({
    where: { meterId: meter.id, status: { in: ["APPROVED", "PENDING"] } },
    orderBy: { readingDate: "desc" },
  });
  if (prior) {
    const priorCons = toNum(prior.consumption);
    const mult = params.spikeMultiplier ?? 3;
    if (priorCons > 0 && consumption > priorCons * mult) flags.push("SPIKE");
  }

  const status = flags.length ? "EXCEPTION" : "APPROVED";

  const reading = await prisma.$transaction(async (tx) => {
    const created = await tx.meterReading.create({
      data: {
        meterId: meter.id,
        readingDate: params.readingDate,
        previousValue: previous,
        currentValue: params.currentValue,
        consumption,
        estimated: params.estimated ?? false,
        rollover: params.rollover ?? false,
        status,
        exceptionFlags: flags,
        notes: params.notes,
        enteredById: params.enteredById,
        billingPeriod: params.billingPeriod,
      },
    });

    if (status === "APPROVED") {
      await tx.meter.update({
        where: { id: meter.id },
        data: { lastReading: params.currentValue },
      });
    }

    return created;
  });

  await writeAudit({
    userId: params.enteredById,
    action: "reading.create",
    entityType: "MeterReading",
    entityId: reading.id,
    metadata: { flags, consumption },
  });

  return reading;
}

export async function approveReading(readingId: string, userId: string) {
  const reading = await prisma.meterReading.findUniqueOrThrow({
    where: { id: readingId },
  });
  if (reading.status !== "EXCEPTION" && reading.status !== "PENDING") {
    throw new Error("Reading is not awaiting approval");
  }

  await prisma.$transaction(async (tx) => {
    await tx.meterReading.update({
      where: { id: readingId },
      data: { status: "APPROVED" },
    });
    await tx.meter.update({
      where: { id: reading.meterId },
      data: { lastReading: reading.currentValue },
    });
  });

  await writeAudit({
    userId,
    action: "reading.approve",
    entityType: "MeterReading",
    entityId: readingId,
  });
}
