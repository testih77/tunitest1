import { AuditAction } from "@prisma/client";
import { prisma } from "../prisma.js";

export async function auditLog(params: {
  actorId?: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  payload?: unknown;
}) {
  await prisma.auditLog.create({
    data: {
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      payload: params.payload as object | undefined
    }
  });
}
