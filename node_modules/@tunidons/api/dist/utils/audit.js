import { prisma } from "../prisma.js";
export async function auditLog(params) {
    await prisma.auditLog.create({
        data: {
            actorId: params.actorId,
            action: params.action,
            entityType: params.entityType,
            entityId: params.entityId,
            payload: params.payload
        }
    });
}
