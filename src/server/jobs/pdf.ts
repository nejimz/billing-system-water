import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/utils";

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export async function generateInvoicePdf(billId: string) {
  const bill = await prisma.bill.findUniqueOrThrow({
    where: { id: billId },
    include: {
      account: { include: { customer: true } },
      lineItems: { orderBy: { sortOrder: "asc" } },
    },
  });
  const settings = await prisma.orgSettings.findFirst();
  const dir = path.join(process.cwd(), "storage", "invoices");
  ensureDir(dir);
  const filePath = path.join(dir, `${bill.invoiceNo ?? bill.id}.pdf`);

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(18).text(settings?.orgName ?? "Water Utility", { align: "left" });
    doc.moveDown();
    doc.fontSize(14).text("WATER BILL / INVOICE");
    doc.fontSize(10);
    doc.text(`Invoice: ${bill.invoiceNo ?? "(draft)"}`);
    doc.text(`Account: ${bill.account.accountNo}`);
    doc.text(`Customer: ${bill.account.customer.name}`);
    doc.text(`Address: ${bill.account.serviceAddress}`);
    doc.text(
      `Period: ${bill.periodStart.toISOString().slice(0, 10)} → ${bill.periodEnd.toISOString().slice(0, 10)}`,
    );
    if (bill.dueDate) doc.text(`Due: ${bill.dueDate.toISOString().slice(0, 10)}`);
    doc.moveDown();
    doc.text(`Consumption: ${bill.consumptionM3.toString()} m³`);
    doc.moveDown();

    for (const line of bill.lineItems) {
      doc.text(
        `${line.description.padEnd(40).slice(0, 40)} ${formatMoney(line.amountCents, settings?.currency)}`,
      );
    }

    doc.moveDown();
    doc.fontSize(12).text(`Total due: ${formatMoney(bill.totalCents, settings?.currency)}`);
    doc.end();
    stream.on("finish", () => resolve());
    stream.on("error", reject);
  });

  await prisma.bill.update({
    where: { id: billId },
    data: { pdfPath: filePath },
  });

  return filePath;
}

export async function generateReceiptPdf(paymentId: string) {
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { id: paymentId },
    include: { account: { include: { customer: true } } },
  });
  const settings = await prisma.orgSettings.findFirst();
  const dir = path.join(process.cwd(), "storage", "receipts");
  ensureDir(dir);
  const filePath = path.join(dir, `${payment.receiptNo ?? payment.id}.pdf`);

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);
    doc.fontSize(18).text(settings?.orgName ?? "Water Utility");
    doc.moveDown();
    doc.fontSize(14).text("PAYMENT RECEIPT");
    doc.fontSize(10);
    doc.text(`Receipt: ${payment.receiptNo}`);
    doc.text(`Status: ${payment.status}`);
    if (payment.status === "VOIDED") {
      doc.fillColor("red").fontSize(16).text("VOIDED", { align: "center" });
      doc.fillColor("black").fontSize(10);
      if (payment.voidReason) doc.text(`Void reason: ${payment.voidReason}`);
      doc.moveDown();
    }
    doc.text(`Account: ${payment.account.accountNo}`);
    doc.text(`Customer: ${payment.account.customer.name}`);
    doc.text(`Amount: ${formatMoney(payment.amountCents, settings?.currency)}`);
    doc.text(`Method: ${payment.method}`);
    if (payment.referenceNo) doc.text(`Reference: ${payment.referenceNo}`);
    doc.text(`Date: ${payment.paidAt.toISOString()}`);
    doc.end();
    stream.on("finish", () => resolve());
    stream.on("error", reject);
  });

  await prisma.payment.update({
    where: { id: paymentId },
    data: { pdfPath: filePath },
  });

  return filePath;
}
