import dotenv from "dotenv";
import path from "node:path";
import { PrismaClient, UserRole, CampaignStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), "apps/api/.env") });

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("Password123!", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@tunidons.tn" },
    update: {},
    create: {
      email: "admin@tunidons.tn",
      passwordHash,
      fullName: "Admin TUNIDONS",
      role: UserRole.ADMIN
    }
  });

  const association = await prisma.user.upsert({
    where: { email: "asso@tunidons.tn" },
    update: {},
    create: {
      email: "asso@tunidons.tn",
      passwordHash,
      fullName: "Association Amal",
      role: UserRole.ASSOCIATION
    }
  });

  await prisma.user.upsert({
    where: { email: "donor@tunidons.tn" },
    update: {},
    create: {
      email: "donor@tunidons.tn",
      passwordHash,
      fullName: "Donor Demo",
      role: UserRole.DONOR
    }
  });

  await prisma.user.upsert({
    where: { email: "company@tunidons.tn" },
    update: {},
    create: {
      email: "company@tunidons.tn",
      passwordHash,
      fullName: "CSR Company Demo",
      role: UserRole.COMPANY
    }
  });

  await prisma.campaign.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      ownerId: association.id,
      title: "Soutien scolaire solidaire",
      description: "Collecte pour fournitures scolaires dans le centre-ouest.",
      goalAmount: 10000,
      status: CampaignStatus.APPROVED
    }
  });

  await prisma.user.update({
    where: { id: admin.id },
    data: {}
  });

  await prisma.dispute.upsert({
    where: { id: "00000000-0000-0000-0000-000000000010" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000010",
      campaignId: "00000000-0000-0000-0000-000000000001",
      openedById: association.id,
      reason: "Delay in supplier delivery",
      details: "Need admin mediation for delayed invoice fulfillment."
    }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
