"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/server/auth/session";
import { createReading, approveReading } from "@/server/domain/readings";
import { generateDraftBills, issueBills, cancelBill } from "@/server/domain/billing";
import { postPayment, voidPayment } from "@/server/domain/payments";
import {
  runCollections,
  recordDisconnect,
  recordReconnect,
} from "@/server/domain/collections";
import { writeAudit } from "@/server/auth/audit";
import { enqueueInvoicePdf, enqueueReceiptPdf } from "@/server/jobs/queues";
import { generateInvoicePdf, generateReceiptPdf } from "@/server/jobs/pdf";
import bcrypt from "bcryptjs";
import type { CustomerClass, PaymentMethod, Role } from "@prisma/client";
import ExcelJS from "exceljs";

export async function createCustomerAction(formData: FormData) {
  await requirePermission("customers.manage");
  const name = String(formData.get("name") || "").trim();
  if (!name) {
    redirect("/app/customers?error=" + encodeURIComponent("Customer name is required"));
  }
  await prisma.customer.create({
    data: {
      name,
      phone: String(formData.get("phone") || "").trim() || null,
      email: String(formData.get("email") || "").trim() || null,
      address: String(formData.get("address") || "").trim() || null,
      idNumber: String(formData.get("idNumber") || "").trim() || null,
    },
  });
  revalidatePath("/app/customers");
  redirect("/app/customers?created=1");
}

export async function createAccountAction(formData: FormData) {
  await requirePermission("accounts.manage");
  const accountNo = String(formData.get("accountNo") || "").trim();
  const customerId = String(formData.get("customerId") || "").trim();
  const zoneId = String(formData.get("zoneId") || "").trim();
  const serviceAddress = String(formData.get("serviceAddress") || "").trim();
  if (!accountNo || !customerId || !zoneId || !serviceAddress) {
    redirect(
      "/app/accounts?error=" +
        encodeURIComponent("Account no, customer, zone, and service address are required"),
    );
  }
  try {
    const account = await prisma.account.create({
      data: {
        accountNo,
        customerId,
        zoneId,
        serviceAddress,
        customerClass: String(formData.get("customerClass") || "RESIDENTIAL") as CustomerClass,
        tariffPlanId: String(formData.get("tariffPlanId") || "").trim() || null,
      },
    });
    await prisma.connection.create({
      data: { accountId: account.id, label: "Primary" },
    });
  } catch (err) {
    const codeName =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: string }).code)
        : "";
    if (codeName === "P2002") {
      redirect(
        "/app/accounts?error=" +
          encodeURIComponent(`Account number ${accountNo} already exists`),
      );
    }
    throw err;
  }
  revalidatePath("/app/accounts");
  redirect("/app/accounts?created=1");
}

export async function createMeterAction(formData: FormData) {
  await requirePermission("meters.manage");
  const serialNo = String(formData.get("serialNo") || "").trim();
  const accountId = String(formData.get("accountId") || "").trim();
  const connectionIdRaw = String(formData.get("connectionId") || "").trim();
  const initial = Number(formData.get("initialReading") || 0);
  if (!serialNo) {
    redirect("/app/meters?error=" + encodeURIComponent("Serial number is required"));
  }
  if (!Number.isFinite(initial) || initial < 0) {
    redirect("/app/meters?error=" + encodeURIComponent("Initial reading must be zero or greater"));
  }

  let connectionId = connectionIdRaw;
  if (!connectionId && accountId) {
    const connection = await prisma.connection.findFirst({
      where: { accountId, active: true },
      orderBy: { createdAt: "asc" },
    });
    if (!connection) {
      redirect(
        "/app/meters?error=" +
          encodeURIComponent("Selected account has no active connection"),
      );
    }
    connectionId = connection.id;
  }
  if (!connectionId) {
    redirect("/app/meters?error=" + encodeURIComponent("Select an account for this meter"));
  }

  try {
    await prisma.meter.create({
      data: {
        serialNo,
        connectionId,
        initialReading: initial,
        lastReading: initial,
        sizeMm: formData.get("sizeMm") ? Number(formData.get("sizeMm")) : null,
        installDate: formData.get("installDate")
          ? new Date(String(formData.get("installDate")))
          : new Date(),
      },
    });
  } catch (err) {
    const codeName =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: string }).code)
        : "";
    if (codeName === "P2002") {
      redirect(
        "/app/meters?error=" + encodeURIComponent(`Serial ${serialNo} already exists`),
      );
    }
    throw err;
  }
  revalidatePath("/app/meters");
  redirect("/app/meters?created=1");
}

export async function createZoneAction(formData: FormData) {
  await requirePermission("zones.manage");
  await prisma.zone.create({
    data: {
      code: String(formData.get("code")),
      name: String(formData.get("name")),
    },
  });
  revalidatePath("/app/settings");
}

export async function createTerminalAction(formData: FormData) {
  await requirePermission("settings.manage");
  const code = String(formData.get("code") || "").trim().toUpperCase();
  const name = String(formData.get("name") || "").trim();
  if (!code || !name) {
    redirect("/app/settings?error=" + encodeURIComponent("Terminal code and name are required"));
  }
  try {
    await prisma.terminal.create({
      data: { code, name, active: true },
    });
  } catch (err) {
    const codeName =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: string }).code)
        : "";
    if (codeName === "P2002") {
      redirect(
        "/app/settings?error=" + encodeURIComponent(`Terminal code ${code} already exists`),
      );
    }
    throw err;
  }
  revalidatePath("/app/settings");
  revalidatePath("/app/payments");
}

export async function updateTerminalAction(formData: FormData) {
  await requirePermission("settings.manage");
  const id = String(formData.get("terminalId"));
  const name = String(formData.get("name") || "").trim();
  const active = formData.get("active") === "1" || formData.get("active") === "on";
  if (!id) {
    redirect("/app/settings?error=" + encodeURIComponent("Missing terminal"));
  }
  try {
    await prisma.terminal.update({
      where: { id },
      data: {
        ...(name ? { name } : {}),
        active,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not update terminal";
    redirect(`/app/settings?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/app/settings");
  revalidatePath("/app/payments");
}

export async function createReadingAction(formData: FormData) {
  const session = await requirePermission("readings.enter");
  const meterId = String(formData.get("meterId") || "").trim();
  const currentValue = Number(formData.get("currentValue"));
  const readingDateRaw = String(formData.get("readingDate") || "").trim();
  if (!meterId) {
    redirect("/app/readings?error=" + encodeURIComponent("Select a meter"));
  }
  if (!Number.isFinite(currentValue)) {
    redirect("/app/readings?error=" + encodeURIComponent("Enter a valid current reading"));
  }
  if (!readingDateRaw) {
    redirect("/app/readings?error=" + encodeURIComponent("Reading date is required"));
  }
  try {
    await createReading({
      meterId,
      currentValue,
      readingDate: new Date(readingDateRaw),
      estimated: formData.get("estimated") === "on",
      rollover: formData.get("rollover") === "on",
      notes: String(formData.get("notes") || "").trim() || undefined,
      enteredById: session.user.id,
      billingPeriod: String(formData.get("billingPeriod") || "").trim() || undefined,
    });
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Could not save reading";
    redirect(`/app/readings?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/app/readings");
  redirect("/app/readings?created=1");
}

export async function approveReadingAction(formData: FormData) {
  const session = await requirePermission("readings.approve");
  const readingId = String(formData.get("readingId") || "").trim();
  if (!readingId) {
    redirect("/app/readings?error=" + encodeURIComponent("Missing reading"));
  }
  try {
    await approveReading(readingId, session.user.id);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Could not approve reading";
    redirect(`/app/readings?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/app/readings");
  redirect("/app/readings?approved=1");
}

export async function importReadingsAction(formData: FormData) {
  const session = await requirePermission("readings.import");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    redirect("/app/readings?error=" + encodeURIComponent("Choose a CSV or XLSX file"));
  }
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    const name = file.name.toLowerCase();
    let rows: { serialNo: string; currentValue: number; readingDate: Date }[] = [];

    if (name.endsWith(".csv")) {
      const text = buf.toString("utf8");
      const lines = text.split(/\r?\n/).filter(Boolean);
      const [, ...data] = lines;
      rows = data.map((line) => {
        const [serialNo, currentValue, readingDate] = line.split(",").map((s) => s.trim());
        return {
          serialNo,
          currentValue: Number(currentValue),
          readingDate: new Date(readingDate),
        };
      });
    } else {
      await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
      const sheet = wb.worksheets[0];
      if (!sheet) {
        redirect("/app/readings?error=" + encodeURIComponent("Workbook has no sheets"));
      }
      sheet.eachRow((row, i) => {
        if (i === 1) return;
        rows.push({
          serialNo: String(row.getCell(1).value ?? ""),
          currentValue: Number(row.getCell(2).value ?? 0),
          readingDate: new Date(String(row.getCell(3).value ?? new Date().toISOString())),
        });
      });
    }

    let ok = 0;
    let skipped = 0;
    for (const r of rows) {
      if (!r.serialNo || !Number.isFinite(r.currentValue)) {
        skipped += 1;
        continue;
      }
      const meter = await prisma.meter.findUnique({ where: { serialNo: r.serialNo } });
      if (!meter) {
        skipped += 1;
        continue;
      }
      await createReading({
        meterId: meter.id,
        currentValue: r.currentValue,
        readingDate: r.readingDate,
        enteredById: session.user.id,
      });
      ok += 1;
    }
    revalidatePath("/app/readings");
    redirect(`/app/readings?imported=${ok}&skipped=${skipped}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Import failed";
    redirect(`/app/readings?error=${encodeURIComponent(message)}`);
  }
}

export async function generateBillsAction(formData: FormData) {
  const session = await requirePermission("bills.generate");
  const periodStartRaw = String(formData.get("periodStart") || "").trim();
  const periodEndRaw = String(formData.get("periodEnd") || "").trim();
  if (!periodStartRaw || !periodEndRaw) {
    redirect("/app/billing?error=" + encodeURIComponent("Period start and end are required"));
  }
  const periodStart = new Date(periodStartRaw);
  const periodEnd = new Date(periodEndRaw);
  if (Number.isNaN(periodStart.getTime()) || Number.isNaN(periodEnd.getTime())) {
    redirect("/app/billing?error=" + encodeURIComponent("Enter valid period dates"));
  }
  if (periodEnd < periodStart) {
    redirect("/app/billing?error=" + encodeURIComponent("Period end must be on or after start"));
  }
  const zoneId = String(formData.get("zoneId") || "").trim() || undefined;
  try {
    const result = await generateDraftBills({
      periodStart,
      periodEnd,
      zoneId,
      userId: session.user.id,
    });
    revalidatePath("/app/billing");
    const generated = result.created.length;
    const skipped = result.exceptions.length;
    redirect(`/app/billing?generated=${generated}&skipped=${skipped}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Could not generate drafts";
    redirect(`/app/billing?error=${encodeURIComponent(message)}`);
  }
}

export async function issueSelectedBillsAction(formData: FormData) {
  const session = await requirePermission("bills.issue");
  const ids = formData.getAll("billIds").map(String).filter(Boolean);
  if (ids.length === 0) {
    redirect("/app/billing?error=" + encodeURIComponent("Select at least one draft bill"));
  }
  try {
    const issued = await issueBills(ids, session.user.id);
    for (const b of issued) {
      try {
        await generateInvoicePdf(b.id);
        await enqueueInvoicePdf(b.id);
      } catch {
        // pdf optional
      }
    }
    revalidatePath("/app/billing");
    redirect(`/app/billing?issued=${issued.length}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Could not issue bills";
    redirect(`/app/billing?error=${encodeURIComponent(message)}`);
  }
}

export async function cancelBillAction(formData: FormData) {
  const session = await requirePermission("bills.cancel");
  const billId = String(formData.get("billId") || "").trim();
  const reason = String(formData.get("reason") || "").trim();
  if (!billId) {
    redirect("/app/billing?error=" + encodeURIComponent("Missing bill"));
  }
  if (!reason) {
    redirect("/app/billing?error=" + encodeURIComponent("Cancellation reason is required"));
  }
  try {
    await cancelBill(billId, session.user.id, reason);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Could not cancel bill";
    redirect(`/app/billing?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/app/billing");
  redirect("/app/billing?cancelled=1");
}

export async function postPaymentAction(formData: FormData) {
  const session = await requirePermission("payments.post");
  const accountId = String(formData.get("accountId") || "");
  const terminalId = String(formData.get("terminalId") || "");
  const amountCents = Math.round(Number(formData.get("amount")) * 100);
  if (!accountId) {
    redirect("/app/payments?error=" + encodeURIComponent("Select an account first"));
  }
  if (!terminalId) {
    redirect("/app/payments?error=" + encodeURIComponent("Select a payment terminal"));
  }
  if (!(amountCents > 0)) {
    redirect("/app/payments?error=" + encodeURIComponent("Enter a payment amount greater than zero"));
  }
  try {
    const payment = await postPayment({
      accountId,
      amountCents,
      method: String(formData.get("method") || "CASH") as PaymentMethod,
      cashierId: session.user.id,
      terminalId,
      referenceNo: String(formData.get("referenceNo") || "").trim() || null,
    });
    try {
      await generateReceiptPdf(payment.id);
      await enqueueReceiptPdf(payment.id);
    } catch {
      // PDF optional; payment already posted
    }
    revalidatePath("/app/payments");
    revalidatePath("/app/accounts");
    redirect(`/app/payments?receipt=${payment.id}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Payment failed";
    redirect(`/app/payments?error=${encodeURIComponent(message)}`);
  }
}

export async function voidPaymentAction(formData: FormData) {
  const session = await requirePermission("accounts.read");
  const role = session.user.role as Role;
  const { hasPermission } = await import("@/server/auth/permissions");
  const allowed =
    hasPermission(role, "payments.void") || hasPermission(role, "payments.void_own_same_day");
  if (!allowed) {
    redirect("/app/payments?error=" + encodeURIComponent("You do not have permission to void payments"));
  }
  try {
    await voidPayment({
      paymentId: String(formData.get("paymentId")),
      userId: session.user.id,
      role,
      reason: String(formData.get("reason") || "Voided"),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Void failed";
    redirect(`/app/payments?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/app/payments");
  redirect("/app/payments?voided=1");
}

export async function postAdjustmentAction(formData: FormData) {
  const session = await requirePermission("adjustments.post");
  const type = String(formData.get("type") || "CREDIT") as "CREDIT" | "DEBIT";
  const amountCents = Math.round(Number(formData.get("amount")) * 100);
  const accountId = String(formData.get("accountId"));
  await prisma.$transaction(async (tx) => {
    await tx.adjustment.create({
      data: {
        accountId,
        type,
        reasonCode: String(formData.get("reasonCode") || "OTHER"),
        reason: String(formData.get("reason") || ""),
        amountCents,
        createdById: session.user.id,
      },
    });
    await tx.account.update({
      where: { id: accountId },
      data: {
        balanceCents: {
          increment: type === "DEBIT" ? amountCents : -amountCents,
        },
      },
    });
  });
  await writeAudit({
    userId: session.user.id,
    action: "adjustment.post",
    entityType: "Adjustment",
    entityId: accountId,
    reason: String(formData.get("reason") || ""),
  });
  revalidatePath("/app/accounts");
}

export async function addNoteAction(formData: FormData) {
  const session = await requirePermission("notes.create");
  await prisma.accountNote.create({
    data: {
      accountId: String(formData.get("accountId")),
      body: String(formData.get("body")),
      createdById: session.user.id,
    },
  });
  revalidatePath(`/app/accounts/${String(formData.get("accountId"))}`);
}

export async function createUserAction(formData: FormData) {
  await requirePermission("users.manage");
  const passwordHash = await bcrypt.hash(String(formData.get("password") || "password123"), 10);
  await prisma.user.create({
    data: {
      email: String(formData.get("email")).toLowerCase(),
      name: String(formData.get("name")),
      role: String(formData.get("role") || "VIEWER") as Role,
      passwordHash,
    },
  });
  revalidatePath("/app/users");
}

export async function updateSettingsAction(formData: FormData) {
  await requirePermission("settings.manage");
  const settings = await prisma.orgSettings.findFirst();
  if (!settings) return;
  const currency = String(formData.get("currency") || "PHP")
    .trim()
    .toUpperCase();
  await prisma.orgSettings.update({
    where: { id: settings.id },
    data: {
      orgName: String(formData.get("orgName")),
      currency: /^[A-Z]{3}$/.test(currency) ? currency : "PHP",
      taxRateBps: Math.round(Number(formData.get("taxRate")) * 100),
      dueDays: Number(formData.get("dueDays")),
      penaltyEnabled: formData.get("penaltyEnabled") === "1",
      penaltyRateBps: Math.round(Number(formData.get("penaltyRate") || 0) * 100),
      penaltyFixedCents: Math.round(Number(formData.get("penaltyFixed") || 0) * 100),
      penaltyGraceDays: Number(formData.get("penaltyGraceDays") || 0),
      disconnectDaysPastDue: Number(formData.get("disconnectDaysPastDue") || 60),
      disconnectMinBalanceCents: Math.round(
        Number(formData.get("disconnectMinBalance") || 0) * 100,
      ),
    },
  });
  revalidatePath("/app");
  revalidatePath("/app/settings");
  revalidatePath("/app/accounts");
  revalidatePath("/app/billing");
  revalidatePath("/app/payments");
  revalidatePath("/app/reports");
  revalidatePath("/app/tariffs");
  revalidatePath("/app/collections");
}

export async function createTariffAction(formData: FormData) {
  await requirePermission("tariffs.manage");
  const plan = await prisma.tariffPlan.create({
    data: {
      code: String(formData.get("code")),
      name: String(formData.get("name")),
      customerClass: String(formData.get("customerClass") || "RESIDENTIAL") as CustomerClass,
    },
  });
  const version = await prisma.tariffVersion.create({
    data: {
      tariffPlanId: plan.id,
      version: 1,
      effectiveFrom: new Date(String(formData.get("effectiveFrom") || new Date().toISOString())),
      fixedChargeCents: Math.round(Number(formData.get("fixedCharge") || 0) * 100),
    },
  });
  // tiers as JSON-ish rows: from,to,rate repeating in form
  const froms = formData.getAll("tierFrom").map(Number);
  const tos = formData.getAll("tierTo").map((v) => (String(v) === "" ? null : Number(v)));
  const rates = formData.getAll("tierRate").map((v) => Math.round(Number(v) * 100));
  for (let i = 0; i < froms.length; i++) {
    await prisma.tariffTier.create({
      data: {
        tariffVersionId: version.id,
        fromM3: froms[i],
        toM3: tos[i],
        rateCentsPerM3: rates[i] ?? 0,
        sortOrder: i,
      },
    });
  }
  revalidatePath("/app/tariffs");
}

export async function replaceMeterAction(formData: FormData) {
  const session = await requirePermission("meters.replace");
  const oldMeterId = String(formData.get("oldMeterId") || "").trim();
  const closing = Number(formData.get("closingReading"));
  const newSerial = String(formData.get("newSerialNo") || "").trim();
  const opening = Number(formData.get("openingReading") || 0);

  if (!oldMeterId || !newSerial) {
    redirect(
      "/app/meters?error=" + encodeURIComponent("Select the old meter and enter a new serial"),
    );
  }
  if (!Number.isFinite(closing)) {
    redirect("/app/meters?error=" + encodeURIComponent("Closing reading is required"));
  }
  if (!Number.isFinite(opening) || opening < 0) {
    redirect("/app/meters?error=" + encodeURIComponent("Opening reading must be zero or greater"));
  }

  try {
    const old = await prisma.meter.findUniqueOrThrow({ where: { id: oldMeterId } });
    if (old.status !== "ACTIVE") {
      redirect("/app/meters?error=" + encodeURIComponent("Only active meters can be replaced"));
    }
    await createReading({
      meterId: old.id,
      currentValue: closing,
      readingDate: new Date(),
      enteredById: session.user.id,
      notes: "Closing reading for meter replacement",
    });

    await prisma.$transaction(async (tx) => {
      const neu = await tx.meter.create({
        data: {
          serialNo: newSerial,
          connectionId: old.connectionId,
          initialReading: opening,
          lastReading: opening,
          installDate: new Date(),
          status: "ACTIVE",
        },
      });
      await tx.meter.update({
        where: { id: old.id },
        data: { status: "REPLACED", replacedById: neu.id },
      });
    });

    await writeAudit({
      userId: session.user.id,
      action: "meter.replace",
      entityType: "Meter",
      entityId: oldMeterId,
      metadata: { newSerial },
    });
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const codeName =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: string }).code)
        : "";
    if (codeName === "P2002") {
      redirect(
        "/app/meters?error=" + encodeURIComponent(`Serial ${newSerial} already exists`),
      );
    }
    const message = err instanceof Error ? err.message : "Meter replacement failed";
    redirect(`/app/meters?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/app/meters");
  redirect("/app/meters?replaced=1");
}

export async function runCollectionsAction() {
  const session = await requirePermission("collections.run");
  try {
    await runCollections(session.user.id);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Collections run failed";
    redirect(`/app/collections?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/app/collections");
  revalidatePath("/app");
  revalidatePath("/app/accounts");
  revalidatePath("/app/billing");
  revalidatePath("/app/reports");
  redirect("/app/collections?ran=1");
}

export async function recordDisconnectAction(formData: FormData) {
  const session = await requirePermission("disconnect.record");
  const accountId = String(formData.get("accountId") || "").trim();
  if (!accountId) {
    redirect("/app/collections?error=" + encodeURIComponent("Missing account"));
  }
  const fee = Number(formData.get("fee") || 0);
  if (!Number.isFinite(fee) || fee < 0) {
    redirect("/app/collections?error=" + encodeURIComponent("Enter a valid fee"));
  }
  try {
    await recordDisconnect({
      accountId,
      userId: session.user.id,
      reason: String(formData.get("reason") || "").trim() || undefined,
      feeCents: Math.round(fee * 100),
    });
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Could not suspend account";
    redirect(`/app/collections?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/app/collections");
  revalidatePath("/app/accounts");
  revalidatePath(`/app/accounts/${accountId}`);
  redirect("/app/collections?suspended=1");
}

export async function recordReconnectAction(formData: FormData) {
  const session = await requirePermission("disconnect.record");
  const accountId = String(formData.get("accountId") || "").trim();
  if (!accountId) {
    redirect("/app/collections?error=" + encodeURIComponent("Missing account"));
  }
  const fee = Number(formData.get("fee") || 0);
  if (!Number.isFinite(fee) || fee < 0) {
    redirect("/app/collections?error=" + encodeURIComponent("Enter a valid fee"));
  }
  try {
    await recordReconnect({
      accountId,
      userId: session.user.id,
      reason: String(formData.get("reason") || "").trim() || undefined,
      feeCents: Math.round(fee * 100),
    });
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = err instanceof Error ? err.message : "Could not reconnect account";
    redirect(`/app/collections?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/app/collections");
  revalidatePath("/app/accounts");
  revalidatePath(`/app/accounts/${accountId}`);
  redirect("/app/collections?reconnected=1");
}
