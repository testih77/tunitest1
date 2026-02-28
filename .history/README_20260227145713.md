# TUNIDONS

Tunisian social crowdfunding platform with integrated financial and accounting tracking.

## Stack

- Monorepo with npm workspaces
- `apps/api`: Node.js + Express + TypeScript + Prisma + PostgreSQL
- `apps/web`: React + TypeScript + Vite + TailwindCSS
- `packages/shared`: shared types
- `prisma`: database schema and seed

## Prerequisites

- Node.js 22+
- npm 10+
- PostgreSQL local instance (pgAdmin is supported)

## Setup (Windows PowerShell)

1. Install dependencies:
```powershell
npm install
```

2. Create env files:
```powershell
copy .env.example .env
copy apps\api\.env.example apps\api\.env
copy apps\web\.env.example apps\web\.env
```

3. Edit root `.env` and set `DATABASE_URL`:
```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/tunidons?schema=public"
```

4. Sync database and seed (choose one schema sync method):
```powershell
npm run prisma:generate
npx prisma db push --schema=prisma/schema.prisma
npm run prisma:seed
```

Alternative:
```powershell
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

5. Run API + Web:
```powershell
npm run dev
```

- Web: `http://localhost:5173`
- API: `http://localhost:4000`

## Seed Accounts

- Admin: `admin@tunidons.tn` / `Mm123456789*`
- Association: `asso@tunidons.tn` / `Password123!`
- Donor: `donor@tunidons.tn` / `Password123!`
- Company: `company@tunidons.tn` / `Password123!`

Note: public registration allows `DONOR`, `ASSOCIATION`, `COMPANY`. `ADMIN` comes from seed.

## Implemented Modules

- Authentication and role-based access (JWT access + refresh)
- Campaign workflow: create -> admin approve -> close
- Donations with payment adapter (`MockPaymentProvider`)
- Financial engine:
  - transaction statuses (`INITIATED`, `CONFIRMED`, `FAILED`, `REFUNDED`)
  - commission 3% on closed campaigns
  - available balance calculation
  - immutable ledger entries
- Expense declaration with receipt upload and admin validation
- Dashboards:
  - campaign KPI
  - donor/company donation history
  - association campaign + expense status + ledger view
  - admin moderation queues
- Disputes:
  - open by donor/company/association
  - resolve by admin
- Reporting:
  - campaign donations CSV (Excel-compatible)
  - campaign PDF
  - company CSR PDF
- CSR:
  - sponsor campaigns
  - partner visibility per campaign

## Security Baseline

- Password hashing (`bcryptjs`)
- JWT auth with protected routes and RBAC middleware
- Rate limiting on auth endpoints
- Input validation with `zod`
- Controlled file upload (`pdf/png/jpg`, max 5MB)
- Audit trail for key financial/admin actions

## Testing

Run API tests:
```powershell
npm run test -w @tunidons/api
```

Includes:
- unit tests for financial calculations
- integration test for donation create/confirm flow

## Core End-to-End Scenario

1. Login as association and create campaign.
2. Login as admin and approve campaign.
3. Login as donor or company and donate (confirm payment mock).
4. KPI updates on campaigns page.
5. Association submits expense with invoice.
6. Admin approves/rejects expense.
7. Admin closes campaign to apply 3% commission.
8. Export CSV/PDF reports.
9. Open and resolve dispute from admin panel.
