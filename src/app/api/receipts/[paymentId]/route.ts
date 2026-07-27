import { readFile } from "fs/promises";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/server/auth/permissions";
import { generateReceiptPdf } from "@/server/jobs/pdf";
import type { Role } from "@prisma/client";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ paymentId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session.user.role as Role;
  if (!hasPermission(role, "payments.print")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { paymentId } = await params;
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: { id: true, receiptNo: true },
  });
  if (!payment) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const filePath = await generateReceiptPdf(payment.id);
    const buffer = await readFile(filePath);
    const filename = `${payment.receiptNo ?? payment.id}.pdf`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Receipt PDF failed", err);
    return NextResponse.json({ error: "Failed to generate receipt" }, { status: 500 });
  }
}
