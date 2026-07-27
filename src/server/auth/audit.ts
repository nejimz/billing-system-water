import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export async function writeAudit(params: {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  reason?: string | null;
  metadata?: Prisma.InputJsonValue | null;
}) {
  await prisma.auditLog.create({
    data: {
      userId: params.userId ?? undefined,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? undefined,
      reason: params.reason ?? undefined,
      metadata: params.metadata ?? undefined,
    },
  });
}
