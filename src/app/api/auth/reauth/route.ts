import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/auth/audit";

const bodySchema = z.object({
  password: z.string().min(1),
  purpose: z.enum(["print_x_reading", "print_z_reading"]).optional(),
  terminalId: z.string().optional(),
});

/** Re-authenticate the current session user (password) before a sensitive action. */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Password required" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, passwordHash: true, active: true, email: true },
  });
  if (!user || !user.active) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!ok) {
    return NextResponse.json({ error: "Incorrect password" }, { status: 403 });
  }

  if (parsed.data.purpose) {
    await writeAudit({
      userId: user.id,
      action: "auth.reauth",
      entityType: "Terminal",
      entityId: parsed.data.terminalId,
      metadata: { purpose: parsed.data.purpose },
    });
  }

  return NextResponse.json({ ok: true });
}
