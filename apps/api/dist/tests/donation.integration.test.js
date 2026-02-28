import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
process.env.NODE_ENV = "test";
process.env.PORT = "4000";
process.env.DATABASE_URL = "postgresql://local/local";
process.env.JWT_ACCESS_SECRET = "test_access_secret_12345";
process.env.JWT_REFRESH_SECRET = "test_refresh_secret_12345";
process.env.APP_URL = "http://localhost:5173";
const state = {
    donation: {
        id: "d1",
        campaignId: "c1",
        donorId: "u-donor",
        amount: 100,
        status: "INITIATED"
    }
};
const { signAccessToken } = await import("../utils/jwt.js");
vi.mock("../utils/audit.js", () => ({
    auditLog: vi.fn(async () => undefined)
}));
vi.mock("../modules/payment.js", () => ({
    paymentProvider: {
        confirmPayment: vi.fn(async () => ({ providerRef: "mock-ref", status: "CONFIRMED" }))
    }
}));
vi.mock("../prisma.js", () => {
    const prisma = {
        campaign: {
            findUnique: vi.fn(async ({ where }) => {
                if (where.id === "c1") {
                    return { id: "c1", status: "APPROVED", goalAmount: 1000, ownerId: "u-asso" };
                }
                return null;
            }),
            update: vi.fn(async () => ({}))
        },
        donation: {
            create: vi.fn(async ({ data }) => ({ ...state.donation, ...data })),
            findUnique: vi.fn(async ({ where }) => (where.id === "d1" ? state.donation : null)),
            update: vi.fn(async ({ data }) => ({ ...state.donation, ...data }))
        },
        transaction: {
            create: vi.fn(async () => ({})),
            updateMany: vi.fn(async () => ({}))
        },
        ledgerEntry: {
            create: vi.fn(async () => ({}))
        },
        $transaction: vi.fn(async (cb) => cb({
            donation: {
                update: vi.fn(async ({ data }) => ({ ...state.donation, ...data }))
            },
            transaction: {
                updateMany: vi.fn(async () => ({}))
            },
            campaign: {
                update: vi.fn(async () => ({}))
            },
            ledgerEntry: {
                create: vi.fn(async () => ({}))
            }
        }))
    };
    return { prisma };
});
const { app } = await import("../app.js");
describe("donation flow integration", () => {
    beforeEach(() => {
        state.donation = {
            id: "d1",
            campaignId: "c1",
            donorId: "u-donor",
            amount: 100,
            status: "INITIATED"
        };
    });
    it("creates and confirms a donation", async () => {
        const token = signAccessToken({ sub: "u-donor", role: "DONOR" });
        const createResponse = await request(app)
            .post("/donations")
            .set("authorization", `Bearer ${token}`)
            .send({ campaignId: "c1", amount: 100 });
        expect(createResponse.status).toBe(201);
        expect(createResponse.body.campaignId).toBe("c1");
        const confirmResponse = await request(app)
            .post("/donations/d1/confirm")
            .set("authorization", `Bearer ${token}`)
            .send();
        expect(confirmResponse.status).toBe(200);
    });
});
