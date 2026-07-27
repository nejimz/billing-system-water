# Water Billing System (MVP)

Single-organization water billing back-office built from [`PRD-water-billing-system.md`](./PRD-water-billing-system.md).

**Stack:** Next.js (TypeScript) · Prisma · PostgreSQL · Auth.js · BullMQ/Redis · Zod · Vitest

## Quick start (Docker — recommended)

```bash
cd /Users/mandot/projects/water-billing-system
docker compose up -d --build
```

App: [http://localhost:3001](http://localhost:3001)  
(Host port **3001** — 3000 is often used by other local containers.)

Stop: `docker compose down`

### Sample dataset (1000 customers + 1 year)

```bash
npm run db:seed:sample
```

Creates ~1000 customers/accounts/meters and 12 months of readings, bills, and payments (charts will have real data). Re-runnable (clears previous `sample-*` / `A-S*` data first).

Password for all: `password123`

| Email | Role |
|-------|------|
| admin@water.local | ADMIN |
| billing@water.local | BILLING |
| reader@water.local | READER |
| cashier@water.local | CASHIER |
| viewer@water.local | VIEWER |
| csr@water.local | CSR |

### Happy path

1. Sign in as `admin@water.local` or `billing@water.local`
2. Confirm seed account `A-1001` / meter `MTR-0001` (last reading 1000)
3. **Readings** → enter current value e.g. `1025` for period dates
4. **Billing** → generate drafts for the period → issue selected
5. **Payments** (cashier/admin) → post payment against `A-1001`
6. **Reports** / **Audit** → verify register and audit trail

### Tests

```bash
npm test
```

Tariff engine fixtures cover tiered charges, tax, rollover, arrears/credits.

## Notes

- Money is stored as **integer cents**
- Issued bills are immutable; use cancel + reason (audited)
- PDF files land under `storage/invoices` and `storage/receipts` (gitignored)
- Not multi-tenant — one org per deployment
