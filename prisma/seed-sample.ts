/**
 * Heavy demo dataset: 1000 customers + ~12 months of readings/bills/payments.
 *
 * Usage:
 *   npm run db:seed:sample
 *
 * Safe to re-run: deletes prior sample-* rows first, keeps users/tariffs/settings.
 */
import {
  PrismaClient,
  type CustomerClass,
  type PaymentMethod,
  type BillStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  addDays,
  addMonths,
  endOfMonth,
  format,
  startOfMonth,
  subMonths,
} from "date-fns";
import { calculateBill } from "../src/server/domain/tariff-engine";

const prisma = new PrismaClient();

const CUSTOMER_COUNT = 1000;
const MONTHS = 12;
const BATCH = 200;

const FIRST_NAMES = [
  "Maria", "Joseph", "Anna", "John", "Carmen", "Paul", "Rita", "Mark", "Helen", "David",
  "Sarah", "Michael", "Laura", "James", "Claire", "Peter", "Nina", "Thomas", "Elena", "Daniel",
];
const LAST_NAMES = [
  "Camilleri", "Borg", "Vella", "Zammit", "Azzopardi", "Galea", "Micallef", "Grech", "Attard", "Spiteri",
  "Farrugia", "Cutajar", "Caruana", "Muscat", "Sammut", "Pace", "Cassar", "Mifsud", "Xuereb", "Baldacchino",
];
const STREETS = [
  "Harbour Street", "Republic Street", "Tower Road", "Main Street", "Valley Road",
  "Church Street", "Seafront", "Garden Lane", "Station Road", "Palm Avenue",
];

const RES_TIERS = [
  { fromM3: 0, toM3: 10, rateCentsPerM3: 50 },
  { fromM3: 10, toM3: 20, rateCentsPerM3: 80 },
  { fromM3: 20, toM3: null, rateCentsPerM3: 120 },
];
const COM_TIERS = [
  { fromM3: 0, toM3: 50, rateCentsPerM3: 90 },
  { fromM3: 50, toM3: null, rateCentsPerM3: 140 },
];

const METHODS: PaymentMethod[] = [
  "CASH",
  "BANK_TRANSFER",
  "MOBILE_MONEY",
  "CARD",
  "CHEQUE",
];

function pad(n: number, w = 4) {
  return String(n).padStart(w, "0");
}

function pick<T>(arr: T[], i: number) {
  return arr[i % arr.length];
}

function randBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

async function ensureBase() {
  const passwordHash = await bcrypt.hash("password123", 10);
  const roles = [
    { email: "admin@water.local", name: "Admin User", role: "ADMIN" as const },
    { email: "billing@water.local", name: "Billing Officer", role: "BILLING" as const },
    { email: "reader@water.local", name: "Meter Reader", role: "READER" as const },
    { email: "cashier@water.local", name: "Cashier", role: "CASHIER" as const },
    { email: "viewer@water.local", name: "Viewer", role: "VIEWER" as const },
    { email: "csr@water.local", name: "Customer Service", role: "CSR" as const },
  ];
  for (const u of roles) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { passwordHash, active: true },
      create: { ...u, passwordHash },
    });
  }

  let settings = await prisma.orgSettings.findFirst();
  if (!settings) {
    settings = await prisma.orgSettings.create({
      data: {
        orgName: "Demo Water Utility",
        currency: "PHP",
        taxRateBps: 1800,
        dueDays: 15,
        penaltyEnabled: true,
        penaltyRateBps: 200,
        penaltyFixedCents: 0,
        penaltyGraceDays: 0,
        disconnectDaysPastDue: 60,
        disconnectMinBalanceCents: 0,
      },
    });
  }

  const zoneDefs = [
    { code: "Z1", name: "Central District" },
    { code: "Z2", name: "North Harbour" },
    { code: "Z3", name: "South Coast" },
    { code: "Z4", name: "West Hills" },
    { code: "Z5", name: "Industrial Park" },
  ];
  const zones = [];
  for (const z of zoneDefs) {
    zones.push(
      await prisma.zone.upsert({
        where: { code: z.code },
        update: { name: z.name, active: true },
        create: z,
      }),
    );
  }

  for (const t of [
    { code: "W1", name: "Window 1" },
    { code: "W2", name: "Window 2" },
    { code: "W3", name: "Window 3" },
  ]) {
    await prisma.terminal.upsert({
      where: { code: t.code },
      update: { name: t.name, active: true },
      create: t,
    });
  }

  const resPlan = await prisma.tariffPlan.upsert({
    where: { code: "RES-STD" },
    update: {},
    create: {
      code: "RES-STD",
      name: "Residential Standard",
      customerClass: "RESIDENTIAL",
    },
  });
  let resVersion = await prisma.tariffVersion.findFirst({
    where: { tariffPlanId: resPlan.id, version: 1 },
    include: { tiers: true },
  });
  if (!resVersion) {
    resVersion = await prisma.tariffVersion.create({
      data: {
        tariffPlanId: resPlan.id,
        version: 1,
        effectiveFrom: new Date("2025-01-01"),
        fixedChargeCents: 200,
        tiers: {
          create: RES_TIERS.map((t, i) => ({
            fromM3: t.fromM3,
            toM3: t.toM3,
            rateCentsPerM3: t.rateCentsPerM3,
            sortOrder: i,
          })),
        },
      },
      include: { tiers: true },
    });
  }

  const comPlan = await prisma.tariffPlan.upsert({
    where: { code: "COM-STD" },
    update: {},
    create: {
      code: "COM-STD",
      name: "Commercial Standard",
      customerClass: "COMMERCIAL",
    },
  });
  let comVersion = await prisma.tariffVersion.findFirst({
    where: { tariffPlanId: comPlan.id, version: 1 },
    include: { tiers: true },
  });
  if (!comVersion) {
    comVersion = await prisma.tariffVersion.create({
      data: {
        tariffPlanId: comPlan.id,
        version: 1,
        effectiveFrom: new Date("2025-01-01"),
        fixedChargeCents: 500,
        tiers: {
          create: COM_TIERS.map((t, i) => ({
            fromM3: t.fromM3,
            toM3: t.toM3,
            rateCentsPerM3: t.rateCentsPerM3,
            sortOrder: i,
          })),
        },
      },
      include: { tiers: true },
    });
  }

  const cashier = await prisma.user.findUniqueOrThrow({
    where: { email: "cashier@water.local" },
  });
  const reader = await prisma.user.findUniqueOrThrow({
    where: { email: "reader@water.local" },
  });

  return { settings, zones, resPlan, resVersion, comPlan, comVersion, cashier, reader };
}

async function clearSampleData() {
  console.log("Clearing previous sample data…");
  // Delete in FK order for sample accounts (A-1xxxx) and sample customers
  const sampleAccounts = await prisma.account.findMany({
    where: { accountNo: { startsWith: "A-S" } },
    select: { id: true },
  });
  const accountIds = sampleAccounts.map((a) => a.id);
  if (accountIds.length) {
    const bills = await prisma.bill.findMany({
      where: { accountId: { in: accountIds } },
      select: { id: true },
    });
    const billIds = bills.map((b) => b.id);
    const payments = await prisma.payment.findMany({
      where: { accountId: { in: accountIds } },
      select: { id: true },
    });
    const paymentIds = payments.map((p) => p.id);

    if (paymentIds.length) {
      await prisma.paymentAllocation.deleteMany({ where: { paymentId: { in: paymentIds } } });
      await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
    }
    if (billIds.length) {
      await prisma.billLineItem.deleteMany({ where: { billId: { in: billIds } } });
      await prisma.bill.deleteMany({ where: { id: { in: billIds } } });
    }
    await prisma.adjustment.deleteMany({ where: { accountId: { in: accountIds } } });
    await prisma.accountNote.deleteMany({ where: { accountId: { in: accountIds } } });

    const connections = await prisma.connection.findMany({
      where: { accountId: { in: accountIds } },
      select: { id: true },
    });
    const connectionIds = connections.map((c) => c.id);
    const meters = await prisma.meter.findMany({
      where: { connectionId: { in: connectionIds } },
      select: { id: true },
    });
    const meterIds = meters.map((m) => m.id);
    if (meterIds.length) {
      await prisma.meterReading.deleteMany({ where: { meterId: { in: meterIds } } });
      await prisma.meter.deleteMany({ where: { id: { in: meterIds } } });
    }
    if (connectionIds.length) {
      await prisma.connection.deleteMany({ where: { id: { in: connectionIds } } });
    }
    await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
  }

  await prisma.customer.deleteMany({ where: { id: { startsWith: "sample-c-" } } });
  console.log("Previous sample data removed.");
}

async function main() {
  const started = Date.now();
  const base = await ensureBase();
  await clearSampleData();

  const taxRateBps = base.settings.taxRateBps;
  const dueDays = base.settings.dueDays;

  // 12 months ending with current month
  const monthStarts: Date[] = [];
  const anchor = startOfMonth(new Date());
  for (let i = MONTHS - 1; i >= 0; i--) {
    monthStarts.push(startOfMonth(subMonths(anchor, i)));
  }

  console.log(
    `Creating ${CUSTOMER_COUNT} customers + ${MONTHS} months of history (${format(monthStarts[0], "yyyy-MM")} → ${format(monthStarts[MONTHS - 1], "yyyy-MM")})…`,
  );

  // --- Customers ---
  const customerRows = Array.from({ length: CUSTOMER_COUNT }, (_, i) => {
    const n = i + 1;
    const name = `${pick(FIRST_NAMES, i)} ${pick(LAST_NAMES, i * 3)}`;
    return {
      id: `sample-c-${pad(n)}`,
      name,
      phone: `+35621${pad(n, 6)}`,
      email: `customer${n}@example.com`,
      address: `${(n % 90) + 1} ${pick(STREETS, i)}`,
      active: true,
    };
  });

  for (let i = 0; i < customerRows.length; i += BATCH) {
    await prisma.customer.createMany({ data: customerRows.slice(i, i + BATCH) });
    process.stdout.write(`\rCustomers ${Math.min(i + BATCH, CUSTOMER_COUNT)}/${CUSTOMER_COUNT}`);
  }
  console.log("\nCustomers created.");

  // --- Accounts / connections / meters ---
  type AcctMeta = {
    accountId: string;
    accountNo: string;
    meterId: string;
    customerClass: CustomerClass;
    isCommercial: boolean;
    reading: number;
  };
  const metas: AcctMeta[] = [];

  for (let i = 0; i < CUSTOMER_COUNT; i++) {
    const n = i + 1;
    const isCommercial = n % 7 === 0;
    const customerClass: CustomerClass = isCommercial ? "COMMERCIAL" : "RESIDENTIAL";
    const zone = pick(base.zones, i);
    const planId = isCommercial ? base.comPlan.id : base.resPlan.id;
    const initial = Math.floor(randBetween(800, 2500));
    const accountNo = `A-S${pad(n)}`;

    const account = await prisma.account.create({
      data: {
        accountNo,
        customerId: `sample-c-${pad(n)}`,
        zoneId: zone.id,
        serviceAddress: customerRows[i].address ?? "Unknown",
        customerClass,
        status: "ACTIVE",
        tariffPlanId: planId,
        balanceCents: 0,
      },
    });
    const connection = await prisma.connection.create({
      data: { accountId: account.id, label: "Primary", active: true },
    });
    const meter = await prisma.meter.create({
      data: {
        serialNo: `MTR-S${pad(n)}`,
        connectionId: connection.id,
        initialReading: initial,
        lastReading: initial,
        installDate: addMonths(monthStarts[0], -1),
        status: "ACTIVE",
        sizeMm: isCommercial ? 25 : 15,
      },
    });
    metas.push({
      accountId: account.id,
      accountNo,
      meterId: meter.id,
      customerClass,
      isCommercial,
      reading: initial,
    });

    if ((i + 1) % 50 === 0 || i + 1 === CUSTOMER_COUNT) {
      process.stdout.write(`\rAccounts/meters ${i + 1}/${CUSTOMER_COUNT}`);
    }
  }
  console.log("\nAccounts and meters created.");

  // --- Monthly history ---
  let invoiceSeq = base.settings.nextInvoiceSeq;
  let receiptSeq = base.settings.nextReceiptSeq;
  let totalReadings = 0;
  let totalBills = 0;
  let totalPayments = 0;

  for (let m = 0; m < MONTHS; m++) {
    const periodStart = monthStarts[m];
    const periodEnd = endOfMonth(periodStart);
    const readingDate = addDays(periodStart, 8);
    const issueDate = addDays(periodStart, 12);
    const dueDate = addDays(issueDate, dueDays);
    const payDate = addDays(issueDate, 5 + (m % 7));

    const readingRows = [];
    const billCreates: {
      meta: AcctMeta;
      consumption: number;
      prev: number;
      curr: number;
      calc: ReturnType<typeof calculateBill>;
      invoiceNo: string;
      status: BillStatus;
      amountPaidCents: number;
      balanceAfter: number;
    }[] = [];

    for (const meta of metas) {
      const prev = meta.reading;
      const consumption = Number(
        (meta.isCommercial ? randBetween(25, 90) : randBetween(4, 35)).toFixed(3),
      );
      const curr = Number((prev + consumption).toFixed(3));
      meta.reading = curr;

      const tiers = meta.isCommercial ? COM_TIERS : RES_TIERS;
      const fixed = meta.isCommercial ? 500 : 200;
      const calc = calculateBill({
        consumptionM3: consumption,
        fixedChargeCents: fixed,
        tiers,
        taxRateBps,
        previousBalanceCents: 0,
      });

      // Payment behavior: 80% paid, 12% partial, 8% unpaid (older months more likely paid)
      const roll = Math.random();
      const ageFactor = m < MONTHS - 2 ? 0.08 : 0; // recent months leave more AR
      let status: BillStatus = "ISSUED";
      let amountPaidCents = 0;
      if (roll < 0.8 + ageFactor) {
        status = "PAID";
        amountPaidCents = calc.currentChargesCents;
      } else if (roll < 0.92 + ageFactor / 2) {
        status = "PARTIALLY_PAID";
        amountPaidCents = Math.floor(calc.currentChargesCents * randBetween(0.3, 0.7));
      } else {
        status = m < MONTHS - 1 ? "OVERDUE" : "ISSUED";
        amountPaidCents = 0;
      }

      const invoiceNo = `INV-${pad(invoiceSeq++, 6)}`;
      readingRows.push({
        meterId: meta.meterId,
        readingDate,
        previousValue: prev,
        currentValue: curr,
        consumption,
        estimated: false,
        rollover: false,
        status: "APPROVED" as const,
        exceptionFlags: [] as string[],
        enteredById: base.reader.id,
        billingPeriod: format(periodStart, "yyyy-MM"),
      });

      billCreates.push({
        meta,
        consumption,
        prev,
        curr,
        calc,
        invoiceNo,
        status,
        amountPaidCents,
        balanceAfter: calc.currentChargesCents - amountPaidCents,
      });
    }

    // Batch readings
    for (let i = 0; i < readingRows.length; i += BATCH) {
      await prisma.meterReading.createMany({ data: readingRows.slice(i, i + BATCH) });
    }
    totalReadings += readingRows.length;

    // Fetch reading ids for this month (by meter + period) — attach via billingPeriod
    const readings = await prisma.meterReading.findMany({
      where: {
        billingPeriod: format(periodStart, "yyyy-MM"),
        meterId: { in: metas.map((x) => x.meterId) },
      },
      select: { id: true, meterId: true },
    });
    const readingByMeter = new Map(readings.map((r) => [r.meterId, r.id]));

    // Create bills one-by-one in batches of transactions for line items
    // Faster: createMany bills without readingId first, then line items — but need bill ids
    // Use chunked creates with nested lineItems
    for (let i = 0; i < billCreates.length; i += 50) {
      const chunk = billCreates.slice(i, i + 50);
      await Promise.all(
        chunk.map(async (b) => {
          const unpaid = b.calc.currentChargesCents - b.amountPaidCents;
          const bill = await prisma.bill.create({
            data: {
              accountId: b.meta.accountId,
              readingId: readingByMeter.get(b.meta.meterId),
              periodStart,
              periodEnd,
              invoiceNo: b.invoiceNo,
              status: b.status,
              consumptionM3: b.consumption,
              subtotalCents: b.calc.subtotalCents,
              taxCents: b.calc.taxCents,
              totalCents: b.calc.currentChargesCents,
              amountPaidCents: b.amountPaidCents,
              dueDate,
              issuedAt: issueDate,
              lineItems: {
                create: b.calc.lines.map((l, idx) => ({
                  code: l.code,
                  description: l.description,
                  quantity: l.quantity,
                  unitCents: l.unitCents,
                  amountCents: l.amountCents,
                  sortOrder: idx,
                })),
              },
            },
          });

          if (b.amountPaidCents > 0) {
            const receiptNo = `RCP-${pad(receiptSeq++, 6)}`;
            await prisma.payment.create({
              data: {
                accountId: b.meta.accountId,
                amountCents: b.amountPaidCents,
                method: pick(METHODS, i + m),
                status: "POSTED",
                receiptNo,
                paidAt: payDate,
                cashierId: base.cashier.id,
                allocations: {
                  create: [{ billId: bill.id, amountCents: b.amountPaidCents }],
                },
              },
            });
            totalPayments += 1;
          }

          if (unpaid > 0) {
            await prisma.account.update({
              where: { id: b.meta.accountId },
              data: { balanceCents: { increment: unpaid } },
            });
          }
        }),
      );
      totalBills += chunk.length;
      process.stdout.write(
        `\rMonth ${format(periodStart, "yyyy-MM")} bills ${Math.min(i + 50, billCreates.length)}/${billCreates.length}`,
      );
    }

    // Update meter last readings for the month
    await Promise.all(
      metas.map((meta) =>
        prisma.meter.update({
          where: { id: meta.meterId },
          data: { lastReading: meta.reading },
        }),
      ),
    );

    console.log(`\nMonth ${format(periodStart, "yyyy-MM")} done.`);
  }

  await prisma.orgSettings.update({
    where: { id: base.settings.id },
    data: {
      nextInvoiceSeq: invoiceSeq,
      nextReceiptSeq: receiptSeq,
    },
  });

  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  console.log("\nSample seed complete.");
  console.log(`  Customers: ${CUSTOMER_COUNT}`);
  console.log(`  Readings:  ${totalReadings}`);
  console.log(`  Bills:     ${totalBills}`);
  console.log(`  Payments:  ${totalPayments}`);
  console.log(`  Elapsed:   ${elapsed}s`);
  console.log("Login: admin@water.local / password123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
