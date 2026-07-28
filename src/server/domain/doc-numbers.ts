import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";

type Db = PrismaClient | Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;

function parseSeq(value: string | null | undefined, prefix: string): number {
  if (!value) return 0;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = value.match(new RegExp(`^${escaped}-(\\d+)$`, "i"));
  return m ? Number(m[1]) : 0;
}

/**
 * Allocate next receipt/invoice number, syncing OrgSettings past any existing rows
 * (seed/reset can leave next*Seq behind and cause unique constraint failures).
 */
export async function allocateDocNo(kind: "receipt" | "invoice", db: Db = prisma) {
  const settings = await db.orgSettings.findFirst();
  if (!settings) throw new Error("Org settings missing");

  if (kind === "receipt") {
    const prefix = settings.receiptPrefix || "RCP";
    const rows = await db.$queryRaw<{ max: string | null }[]>`
      SELECT MAX("receiptNo") AS max FROM "Payment" WHERE "receiptNo" IS NOT NULL
    `;
    const maxSeq = Math.max(settings.nextReceiptSeq - 1, parseSeq(rows[0]?.max, prefix));
    const next = maxSeq + 1;
    await db.orgSettings.update({
      where: { id: settings.id },
      data: { nextReceiptSeq: next + 1 },
    });
    return `${prefix}-${String(next).padStart(6, "0")}`;
  }

  const prefix = settings.invoicePrefix || "INV";
  const rows = await db.$queryRaw<{ max: string | null }[]>`
    SELECT MAX("invoiceNo") AS max FROM "Bill" WHERE "invoiceNo" IS NOT NULL
  `;
  const maxSeq = Math.max(settings.nextInvoiceSeq - 1, parseSeq(rows[0]?.max, prefix));
  const next = maxSeq + 1;
  await db.orgSettings.update({
    where: { id: settings.id },
    data: { nextInvoiceSeq: next + 1 },
  });
  return `${prefix}-${String(next).padStart(6, "0")}`;
}
