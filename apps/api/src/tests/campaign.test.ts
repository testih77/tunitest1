import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { CampaignStatus, Prisma, TransactionStatus } from "@prisma/client";

process.env.NODE_ENV = "test";
process.env.PORT = "4001";
process.env.DATABASE_URL = "postgresql://local/local";
process.env.JWT_ACCESS_SECRET = "test_access_secret_campaign_12345";
process.env.JWT_REFRESH_SECRET = "test_refresh_secret_campaign_12345";
process.env.APP_URL = "http://localhost:5173";

const campaignId = "c2222222-2222-2222-2222-222222222222";
const associationId = "u-asso";
const adminId = "u-admin";

const state = {
  campaign: {
    id: campaignId,
    ownerId: associationId,
    title: "Test Campaign",
    description: "Test Description",
    goalAmount: new Prisma.Decimal(1000),
    collectedAmount: new Prisma.Decimal(0),
    status: CampaignStatus.PENDING,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  confirmedDonationsSum: new Prisma.Decimal(500)
};

const { signAccessToken } = await import("../utils/jwt.js");

vi.mock("../utils/audit.js", () => ({
  auditLog: vi.fn(async () => undefined)
}));

vi.mock("../prisma.js", () => {
  const prisma = {
    campaign: {
      create: vi.fn(async ({ data }: any) => ({ ...state.campaign, ...data })),
      findUnique: vi.fn(async ({ where }: any) => (where.id === campaignId ? state.campaign : null)),
      update: vi.fn(async ({ where, data }: any) => {
        if (where.id === campaignId) {
          Object.assign(state.campaign, data);
          return state.campaign;
        }
        return null;
      })
    },
    donation: {
      aggregate: vi.fn(async () => ({ _sum: { amount: state.confirmedDonationsSum } }))
    },
    ledgerEntry: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async () => ({}))
    },
    platformCommission: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async () => ({}))
    },
    $transaction: vi.fn(async (cb: any) =>
      cb({
        campaign: {
          update: vi.fn(async ({ data }: any) => {
             Object.assign(state.campaign, data);
             return state.campaign;
          })
        },
        ledgerEntry: {
          create: vi.fn(async () => ({}))
        },
        platformCommission: {
          create: vi.fn(async () => ({}))
        }
      })
    )
  };
  return { prisma };
});

const { app } = await import("../app.js");

describe("campaign lifecycle integration", () => {
  beforeEach(() => {
    state.campaign = {
      id: campaignId,
      ownerId: associationId,
      title: "Test Campaign",
      description: "Test Description",
      goalAmount: new Prisma.Decimal(1000),
      collectedAmount: new Prisma.Decimal(0),
      status: CampaignStatus.PENDING,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    state.confirmedDonationsSum = new Prisma.Decimal(500);
  });

  it("creates, approves and closes a campaign", async () => {
    const assoToken = signAccessToken({ sub: associationId, role: "ASSOCIATION" });
    const adminToken = signAccessToken({ sub: adminId, role: "ADMIN" });

    // 1. Create campaign
    const createResponse = await request(app)
      .post("/campaigns")
      .set("authorization", `Bearer ${assoToken}`)
      .send({
        title: "Test Campaign",
        description: "Test Description and more characters for validation",
        goalAmount: 1000
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.status).toBe(CampaignStatus.PENDING);

    // 2. Approve campaign
    const approveResponse = await request(app)
      .post(`/campaigns/${campaignId}/approve`)
      .set("authorization", `Bearer ${adminToken}`)
      .send();

    expect(approveResponse.status).toBe(200);
    expect(approveResponse.body.status).toBe(CampaignStatus.APPROVED);

    // 3. Close campaign (with commission)
    const closeResponse = await request(app)
      .post(`/campaigns/${campaignId}/close`)
      .set("authorization", `Bearer ${adminToken}`)
      .send();

    expect(closeResponse.status).toBe(200);
    expect(closeResponse.body.status).toBe(CampaignStatus.CLOSED);
    expect(closeResponse.body.commission).toBe(15); // 500 * 0.03
  });
});
