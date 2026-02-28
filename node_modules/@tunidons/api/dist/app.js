import express from "express";
import fs from "node:fs";
import path from "node:path";
import helmet from "helmet";
import cors from "cors";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { AuditAction, CampaignStatus, Prisma, TransactionStatus, UserRole } from "@prisma/client";
import { prisma } from "./prisma.js";
import { config } from "./config.js";
import { requireAuth, requireRoles } from "./middleware/auth.js";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "./utils/jwt.js";
import { paymentProvider } from "./modules/payment.js";
import { auditLog } from "./utils/audit.js";
import { calculateAvailableBalance, calculateCommission, computeGoalPercent } from "./utils/finance.js";
import { upload } from "./middleware/upload.js";
import { buildCampaignPdf, buildDonationsCsv } from "./modules/reporting.js";
const registerSchema = z.object({
    email: z.string().email(),
    fullName: z.string().min(2),
    password: z.string().min(8),
    role: z.enum([UserRole.DONOR, UserRole.ASSOCIATION, UserRole.COMPANY])
});
const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8)
});
const campaignSchema = z.object({
    title: z.string().min(4),
    description: z.string().min(10),
    goalAmount: z.number().positive()
});
const donationSchema = z.object({
    campaignId: z.string().uuid(),
    amount: z.number().positive()
});
const expenseSchema = z.object({
    campaignId: z.string().uuid(),
    amount: z.number().positive(),
    description: z.string().min(5)
});
const csrSchema = z.object({
    campaignId: z.string().uuid(),
    amount: z.number().positive()
});
const disputeSchema = z.object({
    campaignId: z.string().uuid(),
    reason: z.string().min(4),
    details: z.string().min(4).optional()
});
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20
});
function singleParam(value) {
    if (typeof value === "string") {
        return value;
    }
    if (Array.isArray(value)) {
        return value[0];
    }
    return "";
}
function requireModel(model, res, modelName) {
    if (!model) {
        res.status(503).json({
            message: `Model ${modelName} unavailable. Run prisma generate and prisma db push/migrate.`
        });
        return false;
    }
    return true;
}
export const app = express();
const prismaAny = prisma;
app.use(helmet());
app.use(cors({ origin: config.APP_URL, credentials: false }));
app.use(express.json({ limit: "1mb" }));
app.get("/health", (_, res) => {
    res.json({ status: "ok" });
});
app.post("/auth/register", authLimiter, async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.flatten() });
    }
    const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (existing) {
        return res.status(409).json({ message: "Email already exists" });
    }
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const user = await prisma.user.create({
        data: {
            email: parsed.data.email,
            fullName: parsed.data.fullName,
            passwordHash,
            role: parsed.data.role
        }
    });
    return res.status(201).json({ id: user.id, email: user.email, role: user.role });
});
app.post("/auth/login", authLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.flatten() });
    }
    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
    }
    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
        return res.status(401).json({ message: "Invalid credentials" });
    }
    const accessToken = signAccessToken({ sub: user.id, role: user.role });
    const refreshToken = signRefreshToken({ sub: user.id, role: user.role });
    return res.json({
        accessToken,
        refreshToken,
        user: { id: user.id, role: user.role, fullName: user.fullName, email: user.email }
    });
});
app.post("/auth/refresh", authLimiter, async (req, res) => {
    const token = req.body?.refreshToken;
    if (!token || typeof token !== "string") {
        return res.status(400).json({ message: "refreshToken required" });
    }
    try {
        const payload = verifyRefreshToken(token);
        const user = await prisma.user.findUnique({ where: { id: payload.sub } });
        if (!user) {
            return res.status(401).json({ message: "Invalid refresh token" });
        }
        const accessToken = signAccessToken({ sub: user.id, role: user.role });
        return res.json({ accessToken });
    }
    catch {
        return res.status(401).json({ message: "Invalid refresh token" });
    }
});
app.get("/me", requireAuth, async (req, res) => {
    const user = await prisma.user.findUnique({
        where: { id: req.auth.userId },
        select: { id: true, email: true, fullName: true, role: true, createdAt: true }
    });
    if (!user) {
        return res.status(404).json({ message: "User not found" });
    }
    return res.json(user);
});
app.get("/campaigns", async (_, res) => {
    const campaigns = await prisma.campaign.findMany({
        orderBy: { createdAt: "desc" },
        select: {
            id: true,
            title: true,
            description: true,
            goalAmount: true,
            collectedAmount: true,
            status: true,
            owner: { select: { fullName: true } }
        }
    });
    return res.json(campaigns);
});
app.get("/campaigns/:id", async (req, res) => {
    const campaignId = singleParam(req.params.id);
    const campaign = await prisma.campaign.findUnique({
        where: { id: campaignId },
        include: { owner: { select: { fullName: true, email: true } }, donations: true, expenses: true }
    });
    if (!campaign) {
        return res.status(404).json({ message: "Campaign not found" });
    }
    return res.json(campaign);
});
app.post("/campaigns", requireAuth, requireRoles(UserRole.ASSOCIATION), async (req, res) => {
    const parsed = campaignSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.flatten() });
    }
    const campaign = await prisma.campaign.create({
        data: {
            ownerId: req.auth.userId,
            title: parsed.data.title,
            description: parsed.data.description,
            goalAmount: new Prisma.Decimal(parsed.data.goalAmount),
            status: CampaignStatus.PENDING
        }
    });
    await auditLog({
        actorId: req.auth?.userId,
        action: AuditAction.CAMPAIGN_CREATED,
        entityType: "campaign",
        entityId: campaign.id,
        payload: { goalAmount: parsed.data.goalAmount }
    });
    return res.status(201).json(campaign);
});
app.post("/campaigns/:id/approve", requireAuth, requireRoles(UserRole.ADMIN), async (req, res) => {
    const campaignId = singleParam(req.params.id);
    const campaign = await prisma.campaign.update({
        where: { id: campaignId },
        data: { status: CampaignStatus.APPROVED }
    });
    await auditLog({
        actorId: req.auth?.userId,
        action: AuditAction.CAMPAIGN_APPROVED,
        entityType: "campaign",
        entityId: campaign.id
    });
    return res.json(campaign);
});
app.post("/campaigns/:id/close", requireAuth, requireRoles(UserRole.ADMIN), async (req, res) => {
    const campaignId = singleParam(req.params.id);
    const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
    if (!campaign) {
        return res.status(404).json({ message: "Campaign not found" });
    }
    const confirmedDonations = await prisma.donation.aggregate({
        where: { campaignId: campaign.id, status: TransactionStatus.CONFIRMED },
        _sum: { amount: true }
    });
    const totalConfirmed = Number(confirmedDonations._sum.amount ?? 0);
    const commission = calculateCommission(totalConfirmed);
    const existingCommission = await prisma.ledgerEntry.findFirst({
        where: { campaignId: campaign.id, entryType: "COMMISSION_APPLIED" }
    });
    if (!requireModel(prismaAny.platformCommission, res, "PlatformCommission")) {
        return;
    }
    const existingCommissionRow = await prismaAny.platformCommission.findUnique({
        where: { campaignId: campaign.id }
    });
    await prisma.$transaction(async (tx) => {
        await tx.campaign.update({
            where: { id: campaign.id },
            data: { status: CampaignStatus.CLOSED, closedAt: new Date() }
        });
        if (!existingCommission && commission > 0) {
            await tx.ledgerEntry.create({
                data: {
                    campaignId: campaign.id,
                    entryType: "COMMISSION_APPLIED",
                    amount: new Prisma.Decimal(commission),
                    debitAccount: "campaign_funds",
                    creditAccount: "platform_commission",
                    metadata: { rate: 0.03, totalConfirmed }
                }
            });
        }
        if (!existingCommissionRow && commission > 0) {
            await tx.platformCommission.create({
                data: {
                    campaignId: campaign.id,
                    rate: new Prisma.Decimal(0.03),
                    baseAmount: new Prisma.Decimal(totalConfirmed),
                    commissionAmount: new Prisma.Decimal(commission)
                }
            });
        }
    });
    return res.json({ campaignId: campaign.id, status: "CLOSED", commission });
});
app.post("/donations", requireAuth, requireRoles(UserRole.DONOR, UserRole.COMPANY), async (req, res) => {
    const parsed = donationSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.flatten() });
    }
    const campaign = await prisma.campaign.findUnique({ where: { id: parsed.data.campaignId } });
    if (!campaign || campaign.status !== CampaignStatus.APPROVED) {
        return res.status(400).json({ message: "Campaign is not open for donations" });
    }
    const donation = await prisma.donation.create({
        data: {
            campaignId: parsed.data.campaignId,
            donorId: req.auth.userId,
            amount: new Prisma.Decimal(parsed.data.amount),
            status: TransactionStatus.INITIATED
        }
    });
    await prisma.transaction.create({
        data: {
            donationId: donation.id,
            actorId: req.auth?.userId,
            campaignId: donation.campaignId,
            amount: donation.amount,
            status: TransactionStatus.INITIATED,
            provider: "MOCK"
        }
    });
    await auditLog({
        actorId: req.auth?.userId,
        action: AuditAction.DONATION_CREATED,
        entityType: "donation",
        entityId: donation.id,
        payload: { amount: parsed.data.amount }
    });
    return res.status(201).json(donation);
});
app.post("/donations/:id/confirm", requireAuth, requireRoles(UserRole.DONOR, UserRole.COMPANY, UserRole.ADMIN), async (req, res) => {
    const donationId = singleParam(req.params.id);
    const donation = await prisma.donation.findUnique({ where: { id: donationId } });
    if (!donation) {
        return res.status(404).json({ message: "Donation not found" });
    }
    if (donation.status !== TransactionStatus.INITIATED) {
        return res.status(400).json({ message: "Donation already processed" });
    }
    const payment = await paymentProvider.confirmPayment({
        donationId: donation.id,
        amount: Number(donation.amount),
        currency: "TND"
    });
    if (payment.status !== "CONFIRMED") {
        await prisma.donation.update({
            where: { id: donation.id },
            data: { status: TransactionStatus.FAILED }
        });
        return res.status(400).json({ message: "Payment failed" });
    }
    const updated = await prisma.$transaction(async (tx) => {
        const updatedDonation = await tx.donation.update({
            where: { id: donation.id },
            data: { status: TransactionStatus.CONFIRMED, confirmedAt: new Date() }
        });
        await tx.transaction.updateMany({
            where: { donationId: donation.id, status: TransactionStatus.INITIATED },
            data: {
                status: TransactionStatus.CONFIRMED,
                providerRef: payment.providerRef
            }
        });
        await tx.campaign.update({
            where: { id: donation.campaignId },
            data: { collectedAmount: { increment: donation.amount } }
        });
        await tx.ledgerEntry.create({
            data: {
                campaignId: donation.campaignId,
                donationId: donation.id,
                entryType: "DONATION_CONFIRMED",
                amount: donation.amount,
                debitAccount: "cash_custody",
                creditAccount: "campaign_funds"
            }
        });
        return updatedDonation;
    });
    await auditLog({
        actorId: req.auth?.userId,
        action: AuditAction.DONATION_CONFIRMED,
        entityType: "donation",
        entityId: donation.id
    });
    return res.json(updated);
});
app.get("/dashboard/campaign/:id", async (req, res) => {
    const campaignId = singleParam(req.params.id);
    const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
    if (!campaign) {
        return res.status(404).json({ message: "Campaign not found" });
    }
    const confirmed = await prisma.donation.aggregate({
        where: { campaignId: campaign.id, status: TransactionStatus.CONFIRMED },
        _sum: { amount: true }
    });
    const expenses = await prisma.expense.aggregate({
        where: { campaignId: campaign.id, status: "APPROVED" },
        _sum: { amount: true }
    });
    const totalConfirmed = Number(confirmed._sum.amount ?? 0);
    const totalExpenses = Number(expenses._sum.amount ?? 0);
    const commissionApplied = campaign.status === CampaignStatus.CLOSED ? calculateCommission(totalConfirmed) : 0;
    const availableBalance = calculateAvailableBalance({
        confirmedDonations: totalConfirmed,
        approvedExpenses: totalExpenses,
        commission: commissionApplied
    });
    return res.json({
        campaignId: campaign.id,
        goalAmount: Number(campaign.goalAmount),
        collected: totalConfirmed,
        expenses: totalExpenses,
        commission: commissionApplied,
        remaining: availableBalance,
        percent: computeGoalPercent(totalConfirmed, Number(campaign.goalAmount)),
        status: campaign.status
    });
});
app.get("/dashboard/my-donations", requireAuth, requireRoles(UserRole.DONOR, UserRole.COMPANY), async (req, res) => {
    const rows = await prisma.donation.findMany({
        where: { donorId: req.auth.userId },
        include: {
            campaign: { select: { title: true, status: true } },
            transactions: { select: { status: true, provider: true, providerRef: true, createdAt: true } }
        },
        orderBy: { createdAt: "desc" }
    });
    return res.json(rows.map((row) => ({
        id: row.id,
        campaignId: row.campaignId,
        campaignTitle: row.campaign.title,
        campaignStatus: row.campaign.status,
        amount: Number(row.amount),
        status: row.status,
        createdAt: row.createdAt,
        transactions: row.transactions
    })));
});
app.get("/association/campaigns", requireAuth, requireRoles(UserRole.ASSOCIATION), async (req, res) => {
    const rows = await prisma.campaign.findMany({
        where: { ownerId: req.auth.userId },
        orderBy: { createdAt: "desc" }
    });
    return res.json(rows.map((row) => ({
        ...row,
        goalAmount: Number(row.goalAmount),
        collectedAmount: Number(row.collectedAmount)
    })));
});
app.get("/association/expenses", requireAuth, requireRoles(UserRole.ASSOCIATION), async (req, res) => {
    const campaigns = await prisma.campaign.findMany({
        where: { ownerId: req.auth.userId },
        select: { id: true }
    });
    const campaignIds = campaigns.map((c) => c.id);
    const rows = await prisma.expense.findMany({
        where: { campaignId: { in: campaignIds } },
        orderBy: { createdAt: "desc" }
    });
    return res.json(rows.map((row) => ({
        ...row,
        amount: Number(row.amount)
    })));
});
app.get("/campaigns/:id/ledger", requireAuth, async (req, res) => {
    const campaignId = singleParam(req.params.id);
    const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
    if (!campaign) {
        return res.status(404).json({ message: "Campaign not found" });
    }
    if (req.auth?.role !== UserRole.ADMIN && campaign.ownerId !== req.auth?.userId) {
        return res.status(403).json({ message: "Forbidden" });
    }
    const entries = await prisma.ledgerEntry.findMany({
        where: { campaignId },
        orderBy: { createdAt: "desc" }
    });
    return res.json(entries.map((entry) => ({
        ...entry,
        amount: Number(entry.amount)
    })));
});
app.post("/expenses", requireAuth, requireRoles(UserRole.ASSOCIATION), upload.single("invoice"), async (req, res) => {
    const parsed = expenseSchema.safeParse({
        campaignId: req.body.campaignId,
        amount: Number(req.body.amount),
        description: req.body.description
    });
    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.flatten() });
    }
    const campaign = await prisma.campaign.findUnique({ where: { id: parsed.data.campaignId } });
    if (!campaign || campaign.ownerId !== req.auth.userId) {
        return res.status(403).json({ message: "Campaign ownership required" });
    }
    const expense = await prisma.expense.create({
        data: {
            campaignId: parsed.data.campaignId,
            submittedById: req.auth.userId,
            amount: new Prisma.Decimal(parsed.data.amount),
            description: parsed.data.description,
            invoicePath: req.file?.path
        }
    });
    await auditLog({
        actorId: req.auth?.userId,
        action: AuditAction.EXPENSE_SUBMITTED,
        entityType: "expense",
        entityId: expense.id,
        payload: { amount: parsed.data.amount }
    });
    return res.status(201).json(expense);
});
app.post("/expenses/:id/approve", requireAuth, requireRoles(UserRole.ADMIN), async (req, res) => {
    const expenseId = singleParam(req.params.id);
    const expense = await prisma.expense.findUnique({ where: { id: expenseId } });
    if (!expense || expense.status !== "SUBMITTED") {
        return res.status(404).json({ message: "Expense not found or already reviewed" });
    }
    const approved = await prisma.$transaction(async (tx) => {
        const row = await tx.expense.update({
            where: { id: expense.id },
            data: {
                status: "APPROVED",
                reviewedById: req.auth.userId,
                reviewedAt: new Date()
            }
        });
        await tx.ledgerEntry.create({
            data: {
                campaignId: row.campaignId,
                expenseId: row.id,
                entryType: "EXPENSE_APPROVED",
                amount: row.amount,
                debitAccount: "campaign_expenses",
                creditAccount: "campaign_funds"
            }
        });
        return row;
    });
    await auditLog({
        actorId: req.auth?.userId,
        action: AuditAction.EXPENSE_APPROVED,
        entityType: "expense",
        entityId: expense.id
    });
    return res.json(approved);
});
app.post("/expenses/:id/reject", requireAuth, requireRoles(UserRole.ADMIN), async (req, res) => {
    const expenseId = singleParam(req.params.id);
    const expense = await prisma.expense.findUnique({ where: { id: expenseId } });
    if (!expense || expense.status !== "SUBMITTED") {
        return res.status(404).json({ message: "Expense not found or already reviewed" });
    }
    const rejected = await prisma.expense.update({
        where: { id: expense.id },
        data: {
            status: "REJECTED",
            reviewedById: req.auth.userId,
            reviewedAt: new Date()
        }
    });
    await auditLog({
        actorId: req.auth?.userId,
        action: AuditAction.EXPENSE_REJECTED,
        entityType: "expense",
        entityId: expense.id
    });
    return res.json(rejected);
});
app.get("/expenses/:id/invoice", requireAuth, async (req, res) => {
    const expenseId = singleParam(req.params.id);
    const expense = await prisma.expense.findUnique({
        where: { id: expenseId },
        include: { campaign: { select: { ownerId: true } } }
    });
    if (!expense || !expense.invoicePath) {
        return res.status(404).json({ message: "Invoice not found" });
    }
    const isAdmin = req.auth?.role === UserRole.ADMIN;
    const isOwner = expense.campaign.ownerId === req.auth?.userId;
    if (!isAdmin && !isOwner) {
        return res.status(403).json({ message: "Forbidden" });
    }
    const absolute = path.resolve(expense.invoicePath);
    if (!fs.existsSync(absolute)) {
        return res.status(404).json({ message: "Invoice file missing" });
    }
    return res.sendFile(absolute);
});
app.post("/csr/sponsor", requireAuth, requireRoles(UserRole.COMPANY), async (req, res) => {
    const parsed = csrSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.flatten() });
    }
    const campaign = await prisma.campaign.findUnique({ where: { id: parsed.data.campaignId } });
    if (!campaign || campaign.status !== CampaignStatus.APPROVED) {
        return res.status(400).json({ message: "Campaign not eligible for sponsorship" });
    }
    const sponsorship = await prisma.campaignSponsor.create({
        data: {
            campaignId: parsed.data.campaignId,
            companyId: req.auth.userId,
            amount: new Prisma.Decimal(parsed.data.amount)
        }
    });
    return res.status(201).json(sponsorship);
});
app.get("/csr/partners/:campaignId", async (req, res) => {
    const campaignId = singleParam(req.params.campaignId);
    const partners = await prisma.campaignSponsor.findMany({
        where: { campaignId },
        include: { company: { select: { fullName: true } } },
        orderBy: { createdAt: "desc" }
    });
    return res.json(partners.map((p) => ({
        id: p.id,
        companyName: p.company.fullName,
        amount: Number(p.amount),
        createdAt: p.createdAt
    })));
});
app.get("/reports/campaign/:id/donations.csv", requireAuth, async (req, res) => {
    const campaignId = singleParam(req.params.id);
    const donations = await prisma.donation.findMany({
        where: { campaignId },
        include: { donor: { select: { email: true, fullName: true } } },
        orderBy: { createdAt: "asc" }
    });
    const csv = buildDonationsCsv(donations.map((row) => ({
        donation_id: row.id,
        donor_name: row.donor.fullName,
        donor_email: row.donor.email,
        amount: Number(row.amount),
        status: row.status,
        created_at: row.createdAt.toISOString()
    })));
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename=campaign-${campaignId}-donations.csv`);
    return res.send(csv);
});
app.get("/reports/campaign/:id/report.pdf", requireAuth, async (req, res) => {
    const campaignId = singleParam(req.params.id);
    const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
    if (!campaign) {
        return res.status(404).json({ message: "Campaign not found" });
    }
    const confirmed = await prisma.donation.aggregate({
        where: { campaignId: campaign.id, status: TransactionStatus.CONFIRMED },
        _sum: { amount: true }
    });
    const expenses = await prisma.expense.aggregate({
        where: { campaignId: campaign.id, status: "APPROVED" },
        _sum: { amount: true }
    });
    const totalConfirmed = Number(confirmed._sum.amount ?? 0);
    const totalExpenses = Number(expenses._sum.amount ?? 0);
    const commission = campaign.status === CampaignStatus.CLOSED ? calculateCommission(totalConfirmed) : 0;
    const buffer = await buildCampaignPdf({
        campaignTitle: campaign.title,
        goalAmount: Number(campaign.goalAmount),
        collectedAmount: totalConfirmed,
        approvedExpenses: totalExpenses,
        availableBalance: calculateAvailableBalance({
            confirmedDonations: totalConfirmed,
            approvedExpenses: totalExpenses,
            commission
        })
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=campaign-${campaign.id}.pdf`);
    return res.send(buffer);
});
app.get("/admin/audit-logs", requireAuth, requireRoles(UserRole.ADMIN), async (req, res) => {
    const logs = await prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 200
    });
    return res.json(logs);
});
app.get("/admin/transactions", requireAuth, requireRoles(UserRole.ADMIN), async (_req, res) => {
    const rows = await prisma.transaction.findMany({
        include: {
            donation: { select: { donorId: true } },
            campaign: { select: { title: true } }
        },
        orderBy: { createdAt: "desc" },
        take: 300
    });
    return res.json(rows.map((row) => ({
        ...row,
        amount: Number(row.amount)
    })));
});
app.get("/admin/commissions", requireAuth, requireRoles(UserRole.ADMIN), async (_req, res) => {
    if (!requireModel(prismaAny.platformCommission, res, "PlatformCommission")) {
        return;
    }
    const rows = await prismaAny.platformCommission.findMany({
        include: { campaign: { select: { title: true } } },
        orderBy: { createdAt: "desc" }
    });
    return res.json(rows.map((row) => ({
        ...row,
        rate: Number(row.rate),
        baseAmount: Number(row.baseAmount),
        commissionAmount: Number(row.commissionAmount)
    })));
});
app.get("/admin/campaigns/pending", requireAuth, requireRoles(UserRole.ADMIN), async (_req, res) => {
    const campaigns = await prisma.campaign.findMany({
        where: { status: CampaignStatus.PENDING },
        include: { owner: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: "asc" }
    });
    return res.json(campaigns.map((campaign) => ({
        ...campaign,
        goalAmount: Number(campaign.goalAmount),
        collectedAmount: Number(campaign.collectedAmount)
    })));
});
app.get("/admin/expenses/pending", requireAuth, requireRoles(UserRole.ADMIN), async (_req, res) => {
    const expenses = await prisma.expense.findMany({
        where: { status: "SUBMITTED" },
        include: {
            campaign: { select: { title: true } },
            submittedBy: { select: { fullName: true, email: true } }
        },
        orderBy: { createdAt: "asc" }
    });
    return res.json(expenses.map((expense) => ({
        ...expense,
        amount: Number(expense.amount)
    })));
});
app.post("/disputes", requireAuth, requireRoles(UserRole.ASSOCIATION, UserRole.COMPANY, UserRole.DONOR), async (req, res) => {
    if (!requireModel(prismaAny.dispute, res, "Dispute")) {
        return;
    }
    const parsed = disputeSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.flatten() });
    }
    const campaign = await prisma.campaign.findUnique({ where: { id: parsed.data.campaignId } });
    if (!campaign) {
        return res.status(404).json({ message: "Campaign not found" });
    }
    const row = await prismaAny.dispute.create({
        data: {
            campaignId: parsed.data.campaignId,
            openedById: req.auth.userId,
            reason: parsed.data.reason,
            details: parsed.data.details
        }
    });
    await auditLog({
        actorId: req.auth?.userId,
        action: "DISPUTE_OPENED",
        entityType: "dispute",
        entityId: row.id,
        payload: { campaignId: row.campaignId }
    });
    return res.status(201).json(row);
});
app.get("/admin/disputes", requireAuth, requireRoles(UserRole.ADMIN), async (_req, res) => {
    if (!requireModel(prismaAny.dispute, res, "Dispute")) {
        return;
    }
    const disputes = await prismaAny.dispute.findMany({
        include: {
            campaign: { select: { title: true } },
            openedBy: { select: { fullName: true, email: true } },
            handledBy: { select: { fullName: true, email: true } }
        },
        orderBy: { createdAt: "desc" }
    });
    return res.json(disputes);
});
app.post("/admin/disputes/:id/resolve", requireAuth, requireRoles(UserRole.ADMIN), async (req, res) => {
    if (!requireModel(prismaAny.dispute, res, "Dispute")) {
        return;
    }
    const disputeId = singleParam(req.params.id);
    const dispute = await prismaAny.dispute.findUnique({ where: { id: disputeId } });
    if (!dispute || dispute.status !== "OPEN") {
        return res.status(404).json({ message: "Dispute not found or already resolved" });
    }
    const updated = await prismaAny.dispute.update({
        where: { id: dispute.id },
        data: {
            status: "RESOLVED",
            handledById: req.auth.userId,
            resolvedAt: new Date()
        }
    });
    await auditLog({
        actorId: req.auth?.userId,
        action: "DISPUTE_RESOLVED",
        entityType: "dispute",
        entityId: updated.id
    });
    return res.json(updated);
});
app.get("/company/sponsorships", requireAuth, requireRoles(UserRole.COMPANY), async (req, res) => {
    const rows = await prisma.campaignSponsor.findMany({
        where: { companyId: req.auth.userId },
        include: { campaign: { select: { title: true, status: true } } },
        orderBy: { createdAt: "desc" }
    });
    return res.json(rows.map((row) => ({
        ...row,
        amount: Number(row.amount)
    })));
});
app.get("/reports/company/csr.pdf", requireAuth, requireRoles(UserRole.COMPANY), async (req, res) => {
    const sponsorships = await prisma.campaignSponsor.findMany({
        where: { companyId: req.auth.userId },
        include: { campaign: { select: { title: true } } }
    });
    const total = sponsorships.reduce((sum, row) => sum + Number(row.amount), 0);
    const buffer = await buildCampaignPdf({
        campaignTitle: "CSR Portfolio",
        goalAmount: total,
        collectedAmount: total,
        approvedExpenses: 0,
        availableBalance: total
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=csr-report.pdf");
    return res.send(buffer);
});
app.use((err, _req, res, _next) => {
    console.error(err);
    return res.status(500).json({ message: "Internal server error" });
});
