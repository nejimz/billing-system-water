import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("password123", 10);

  const roles: { email: string; name: string; role: Role }[] = [
    { email: "admin@water.local", name: "Admin User", role: "ADMIN" },
    { email: "billing@water.local", name: "Billing Officer", role: "BILLING" },
    { email: "reader@water.local", name: "Meter Reader", role: "READER" },
    { email: "cashier@water.local", name: "Cashier", role: "CASHIER" },
    { email: "viewer@water.local", name: "Viewer", role: "VIEWER" },
    { email: "csr@water.local", name: "Customer Service", role: "CSR" },
  ];

  for (const u of roles) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { passwordHash, role: u.role, name: u.name, active: true },
      create: { ...u, passwordHash },
    });
  }

  await prisma.orgSettings.deleteMany();
  await prisma.orgSettings.create({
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

  const zone = await prisma.zone.upsert({
    where: { code: "Z1" },
    update: { name: "Central District" },
    create: { code: "Z1", name: "Central District" },
  });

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

  const plan = await prisma.tariffPlan.upsert({
    where: { code: "RES-STD" },
    update: {},
    create: {
      code: "RES-STD",
      name: "Residential Standard",
      customerClass: "RESIDENTIAL",
    },
  });

  const existingVersion = await prisma.tariffVersion.findFirst({
    where: { tariffPlanId: plan.id, version: 1 },
  });

  if (!existingVersion) {
    await prisma.tariffVersion.create({
      data: {
        tariffPlanId: plan.id,
        version: 1,
        effectiveFrom: new Date("2026-01-01"),
        fixedChargeCents: 200,
        tiers: {
          create: [
            { fromM3: 0, toM3: 10, rateCentsPerM3: 50, sortOrder: 0 },
            { fromM3: 10, toM3: 20, rateCentsPerM3: 80, sortOrder: 1 },
            { fromM3: 20, toM3: null, rateCentsPerM3: 120, sortOrder: 2 },
          ],
        },
      },
    });
  }

  const customer = await prisma.customer.upsert({
    where: { id: "seed-customer-1" },
    update: {},
    create: {
      id: "seed-customer-1",
      name: "Maria Camilleri",
      phone: "+35620000000",
      address: "12 Harbour Street",
    },
  });

  let account = await prisma.account.findUnique({ where: { accountNo: "A-1001" } });
  if (!account) {
    account = await prisma.account.create({
      data: {
        accountNo: "A-1001",
        customerId: customer.id,
        zoneId: zone.id,
        serviceAddress: "12 Harbour Street",
        customerClass: "RESIDENTIAL",
        tariffPlanId: plan.id,
      },
    });
  }

  let connection = await prisma.connection.findFirst({ where: { accountId: account.id } });
  if (!connection) {
    connection = await prisma.connection.create({
      data: { accountId: account.id, label: "Primary" },
    });
  }

  await prisma.meter.upsert({
    where: { serialNo: "MTR-0001" },
    update: {},
    create: {
      serialNo: "MTR-0001",
      connectionId: connection.id,
      initialReading: 1000,
      lastReading: 1000,
      installDate: new Date("2025-01-01"),
      status: "ACTIVE",
    },
  });

  console.log("Seed complete. Login: admin@water.local / password123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
