import { auth } from "@/auth";
import type { Role } from "@prisma/client";
import { hasPermission, type Permission } from "./permissions";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}

export async function requireSession() {
  const session = await auth();
  if (!session?.user?.id) {
    throw new AuthError("Unauthorized", 401);
  }
  return session;
}

export async function requirePermission(permission: Permission) {
  const session = await requireSession();
  if (!hasPermission(session.user.role as Role, permission)) {
    throw new AuthError(`Missing permission: ${permission}`, 403);
  }
  return session;
}
