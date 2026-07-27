# Product Requirements Document (PRD)
# Water Billing System

| Field | Value |
|-------|--------|
| **Product** | Water Billing System (WBS) |
| **Version** | 1.0 |
| **Status** | Draft |
| **Owner** | TBD |
| **Last updated** | 2026-07-26 |
| **Audience** | Product, Engineering, Operations, Finance, Stakeholders |

---

## 1. Overview

### 1.1 Problem
Water utilities still often rely on spreadsheets, paper meter books, or fragmented tools for readings, tariff calculation, invoicing, and collections. That causes billing errors, delayed revenue, weak audit trails, and poor customer visibility into usage and dues.

### 1.2 Solution
A water billing platform that manages customers and meters, captures consumption, applies configurable tariffs, generates bills, records payments, and provides operational and financial reporting — with an audit trail suitable for utility operations.

### 1.3 Product vision
Become the system of record for water consumption billing: accurate bills, faster collections, and transparent customer accounts.

### 1.4 Goals
1. Calculate bills correctly from meter readings and configured tariffs.
2. Reduce billing cycle time from reading → invoice → collection.
3. Provide a clear customer account ledger (charges, payments, balance).
4. Support audits with immutable billing and payment history.
5. Support multiple service areas / zones **within one organization** (not multi-tenant).

### 1.4.1 Deployment model
**Single-tenant / single-organization application.**  
One deployment serves one utility (or one operating company). There is no multi-tenant SaaS model (no per-utility isolation, no tenant switcher, no shared app serving many unrelated utilities).

- Configuration (tariffs, tax, zones, bill labels, currency) is still **dynamic** for that organization.
- Multiple zones/districts under the same org are in scope.
- Serving a second unrelated utility = a **separate deployment** (or a future product decision), not tenants inside this app.

### 1.5 Non-goals (v1)
- Multi-tenant SaaS (multiple unrelated utilities in one app)
- Full SCADA / real-time smart-meter network management
- Field workforce routing optimization (beyond basic reading assignment)
- Electricity or multi-utility billing in the same product
- Full ERP/GL replacement (export/posting only)

---

## 2. Users & Personas

| Persona | Needs |
|---------|--------|
| **Billing Officer** | Run billing cycles, review exceptions, issue invoices, adjustments |
| **Meter Reader / Field Staff** | Capture readings (mobile or paper entry), flag inaccessible meters |
| **Cashier / Collections** | Post payments, receipts, partial payments, allocate to bills |
| **Customer Service** | Look up accounts, explain bills, raise complaints / service requests |
| **Finance / Accountant** | Period reports, aging, revenue, payment reconciliation |
| **Admin / Tariff Manager** | Configure rates, zones, fees, users, roles |
| **Customer (optional portal)** | View bills, usage history, pay online, download receipts |

---

## 3. Scope

### 3.1 In scope (MVP)
- Customer & account management
- Property / connection / meter registry
- Meter reading capture (manual entry + CSV import)
- Tariff engine (fixed charge + volumetric tiers)
- Billing cycle generation & invoice PDF
- Payments & receipts
- Adjustments / credits / penalties (basic)
- Arrears & aging
- Role-based access control
- Core operational & finance reports
- Audit log of critical actions

### 3.2 Out of scope (MVP)
- Smart meter AMI live ingestion
- Mobile offline reading app (Phase 2)
- Online payment gateway (Phase 2)
- SMS/email notifications (Phase 2)
- GIS map of connections (Phase 2+)
- Disconnection workflow automation (Phase 2)

---

## 4. Domain model (core entities)

```
Utility / Organization
  └── Service Area / Zone
        └── Customer
              └── Account (billing account)
                    └── Connection (service point)
                          └── Meter
                                └── Reading
                    └── Bill / Invoice
                    └── Payment
                    └── Adjustment / Ledger Entry
```

### Key definitions
- **Customer**: person or organization responsible for payment.
- **Account**: billing container; one customer may have multiple accounts.
- **Connection**: physical water service at a property.
- **Meter**: device measuring consumption (m³).
- **Reading**: meter value at a point in time (current, previous, estimated).
- **Bill**: calculated charge for a period; becomes an invoice when issued.
- **Ledger**: running balance of charges − payments − credits.

---

## 5. Functional requirements

### 5.1 Customer & account management
| ID | Requirement | Priority |
|----|-------------|----------|
| CA-01 | Create / update / deactivate customers with KYC fields (name, ID, contacts, address) | Must |
| CA-02 | Create billing accounts linked to customer + service address | Must |
| CA-03 | Support account statuses: Active, Suspended, Closed, Pending | Must |
| CA-04 | Link one or more connections/meters to an account | Must |
| CA-05 | Search accounts by account no., meter no., name, phone, address | Must |
| CA-06 | View account timeline: readings, bills, payments, notes | Must |

### 5.2 Meter registry
| ID | Requirement | Priority |
|----|-------------|----------|
| MT-01 | Register meters (serial, type, install date, initial reading, size) | Must |
| MT-02 | Assign meter to connection; support meter replacement with closing/opening reading | Must |
| MT-03 | Track meter status: Active, Faulty, Replaced, Removed | Must |
| MT-04 | Support estimated readings when meter inaccessible | Must |
| MT-05 | Detect and flag abnormal consumption (spike / zero / rollback) | Should |

### 5.3 Meter reading
| ID | Requirement | Priority |
|----|-------------|----------|
| RD-01 | Create reading routes / batches by zone or route | Must |
| RD-02 | Enter current reading with date and reader ID | Must |
| RD-03 | Auto-compute consumption = current − previous (handle rollover rules) | Must |
| RD-04 | Reject invalid readings (current < previous unless rollover/replacement flagged) | Must |
| RD-05 | Import readings via CSV/Excel template | Must |
| RD-06 | Reading approval workflow for exceptions | Should |
| RD-07 | Mobile reading capture with photo (Phase 2) | Could |

### 5.4 Tariff & charge configuration
| ID | Requirement | Priority |
|----|-------------|----------|
| TR-01 | Configure tariff plans by customer class (residential, commercial, industrial, government) | Must |
| TR-02 | Support fixed monthly charge + volumetric tiers (e.g. 0–10 m³, 11–20 m³, …) | Must |
| TR-03 | Support effective date ranges for tariffs (versioned rates) | Must |
| TR-04 | Configurable VAT/tax, sanitation/sewer surcharge (often % of water or fixed) | Must |
| TR-05 | Late payment penalty / interest rules | Should |
| TR-06 | Minimum charge and zero-consumption bill behavior | Must |
| TR-07 | Zone- or diameter-based connection fees | Should |

**Example tariff (illustrative only)**  
Residential monthly:
- Fixed charge: 2.00
- 0–10 m³ @ 0.50 / m³  
- 11–20 m³ @ 0.80 / m³  
- 21+ m³ @ 1.20 / m³  
- Tax: 18% on taxable amount  
*(Actual rates are configurable; not hard-coded.)*

### 5.5 Billing cycle
| ID | Requirement | Priority |
|----|-------------|----------|
| BL-01 | Define billing period (monthly default; custom date range supported) | Must |
| BL-02 | Generate draft bills for selected zone/route/account set | Must |
| BL-03 | Bill calculation: usage × tier rates + fixed + fees + tax − credits | Must |
| BL-04 | Preview/exception list before issue (missing reading, abnormal usage, zero meter) | Must |
| BL-05 | Issue bills (lock amounts); generate invoice number sequence | Must |
| BL-06 | Generate printable/PDF invoice (account, usage, breakdown, due date, barcode/QR optional) | Must |
| BL-07 | Rebill / cancel & reissue with audit reason | Must |
| BL-08 | Support estimated bill when no reading, with later true-up | Should |
| BL-09 | Batch print / export invoices | Should |

### 5.6 Payments & collections
| ID | Requirement | Priority |
|----|-------------|----------|
| PY-01 | Record payment (cash, bank transfer, cheque, mobile money, card) | Must |
| PY-02 | Allocate payment to oldest unpaid bill by default (configurable) | Must |
| PY-03 | Support partial payments | Must |
| PY-04 | Issue official receipt with unique receipt number | Must |
| PY-05 | Reverse/void payment with authorized reason | Must |
| PY-06 | Show account balance and aging buckets (30/60/90+) | Must |
| PY-07 | Online payment gateway + auto-receipt (Phase 2) | Could |
| PY-08 | Payment import from bank statement / collection partner | Should |

### 5.7 Adjustments & exceptions
| ID | Requirement | Priority |
|----|-------------|----------|
| AD-01 | Post credit/debit adjustments with reason codes | Must |
| AD-02 | Leak relief / billing dispute adjustment workflow | Should |
| AD-03 | Write-off process with dual approval above threshold | Should |
| AD-04 | Penalty waive | Should |

### 5.8 Disconnection / reconnection (Phase 2)
| ID | Requirement | Priority |
|----|-------------|----------|
| DC-01 | Generate disconnection candidate list from overdue rules | Should |
| DC-02 | Record disconnection / reconnection events and fees | Should |
| DC-03 | Block new bills or flag suspended accounts | Should |

### 5.9 Customer portal / notifications (Phase 2)
| ID | Requirement | Priority |
|----|-------------|----------|
| CP-01 | Customer login to view bills, usage, balance | Could |
| CP-02 | Download invoice/receipt PDF | Could |
| CP-03 | SMS/email bill-ready and payment reminders | Could |

### 5.10 Admin, security & audit
| ID | Requirement | Priority |
|----|-------------|----------|
| SEC-01 | Role-based permissions using the matrix in **§5.10.1** (Admin, Billing, Reader, Cashier, Viewer; optional Customer Service) | Must |
| SEC-02 | Audit log for bill issue, payment, adjustment, tariff change, user change | Must |
| SEC-03 | Soft-delete / deactivate; no silent hard-delete of financial records | Must |
| SEC-04 | Password policy / SSO (SSO Phase 2) | Should |
| SEC-05 | Users have exactly one primary role in MVP (multi-role optional later) | Must |
| SEC-06 | Sensitive actions require reason note + audit (void payment, cancel bill, tariff change, write-off) | Must |
| SEC-07 | Dual approval for write-offs / voids above configurable amount threshold | Should |

### 5.10.1 User access levels (RBAC)

**Principle:** least privilege. UI hides unauthorized actions; server enforces the same rules (never UI-only checks).

#### Roles

| Role | Purpose |
|------|---------|
| **Admin** | System setup: users, roles assignment, tariffs, zones, org settings |
| **Billing** | Run billing cycle: review readings, generate/issue bills, adjustments |
| **Reader** | Capture meter readings only (entry/import for assigned routes) |
| **Cashier** | Collect payments and issue receipts; no tariff or bill-issue rights |
| **Viewer** | Read-only access to accounts, bills, and allowed reports |
| **Customer Service (CSR)** *(optional MVP)* | Account lookup, explain bills, add notes / service requests; no money posting unless also Cashier |

*Finance users typically use **Viewer** + report exports, or **Billing** if they also run cycles. Do not invent a separate Finance role unless needed later.*

#### Permission matrix

Legend: **F** = Full (create/edit/execute) · **R** = Read only · **O** = Own/assigned scope only · **A** = Approve / dual-control · **—** = No access

| Capability | Admin | Billing | Reader | Cashier | Viewer | CSR |
|------------|:-----:|:-------:|:------:|:-------:|:------:|:---:|
| **Users & access** ||||||&nbsp;|
| Manage users (create/deactivate) | F | — | — | — | — | — |
| Assign roles | F | — | — | — | — | — |
| View audit log | F | R | — | — | — | — |
| **Master data** ||||||&nbsp;|
| Zones / routes / org settings | F | R | — | — | R | R |
| Customer create/edit | F | F | — | R | R | F |
| Account create/edit / status | F | F | — | R | R | R |
| Connection & meter registry | F | F | R | R | R | R |
| Meter replacement | F | F | O | — | — | — |
| **Tariffs** ||||||&nbsp;|
| View tariff plans | F | R | — | R | R | R |
| Create/edit tariffs (effective-dated) | F | — | — | — | — | — |
| Activate / retire tariff versions | F | — | — | — | — | — |
| **Readings** ||||||&nbsp;|
| Enter readings | F | F | F | — | — | — |
| Import readings (CSV) | F | F | F | — | — | — |
| Approve exception readings | F | F | — | — | — | — |
| **Billing** ||||||&nbsp;|
| Generate draft bills | F | F | — | — | — | — |
| Issue bills / invoices | F | F | — | — | — | — |
| Cancel & reissue bill | F | F | — | — | — | — |
| Print / export invoices | F | F | — | R | R | R |
| Post billing adjustments / credits | F | F | — | — | — | — |
| Write-off (above threshold) | A | A | — | — | — | — |
| **Payments** ||||||&nbsp;|
| Post payment | F | — | — | F | — | — |
| Partial payment | F | — | — | F | — | — |
| Print receipt | F | — | — | F | — | — |
| Void / reverse payment | F | A | — | A* | — | — |
| End-of-day cashier report | F | R | — | O | R | — |
| **Account view** ||||||&nbsp;|
| Search accounts | F | F | R | F | F | F |
| View ledger / bills / balance | F | F | R | F | F | F |
| Add customer notes / complaints | F | F | — | F | — | F |
| **Disconnection (Phase 2)** ||||||&nbsp;|
| Generate disconnect candidates | F | F | — | — | R | R |
| Record disconnect / reconnect | F | F | O | — | — | — |
| **Reports** ||||||&nbsp;|
| Billing register | F | F | — | — | R | R |
| Collections report | F | R | — | O | R | R |
| Aging receivables | F | F | — | R | R | R |
| Consumption / missing readings | F | F | R | — | R | R |
| Export CSV/Excel | F | F | R | O | R | R |
| **Customer portal (Phase 2)** ||||||&nbsp;|
| Portal access (own account only) | — | — | — | — | — | — |

\*Cashier may void **same-day, own** payments only if policy allows; otherwise void requires Billing or Admin (and dual approval above threshold).

#### Access rules (normative)
1. Unauthorized API/UI actions return **403**; attempts are audit-logged when related to money or tariffs.
2. **Tariff changes** never apply retroactively to already **Issued** bills.
3. **Reader** cannot see payment amounts beyond what’s needed for reading context (prefer hide payment posting entirely).
4. **Viewer** cannot mutate any financial or master-data records.
5. Account **Close** / **Suspend** is Admin or Billing only.
6. Production data export of full customer PII may be Admin-only (configurable).

#### SEC requirements mapped to matrix
| ID | Requirement | Priority |
|----|-------------|----------|
| SEC-08 | Enforce §5.10.1 matrix on every money-affecting and tariff endpoint | Must |
| SEC-09 | Support deactivating users without deleting audit/financial history | Must |
| SEC-10 | Session timeout for back-office users (configurable; default 30 minutes idle) | Should |

### 5.11 Reporting
| ID | Requirement | Priority |
|----|-------------|----------|
| RP-01 | Billing register for period (issued amount, accounts billed) | Must |
| RP-02 | Collection report by date, cashier, method | Must |
| RP-03 | Aging receivables | Must |
| RP-04 | Consumption by zone / customer class | Must |
| RP-05 | Unbilled accounts / missing readings | Must |
| RP-06 | Tariff revenue breakdown | Should |
| RP-07 | Export CSV/Excel for all major reports | Must |

---

## 6. Bill calculation rules (normative)

For each account in a billing period:

1. Determine **previous reading** and **current reading** (or estimate).
2. Compute **consumption** (m³), applying meter rollover/replacement rules.
3. Select **active tariff** for account class/effective date.
4. Apply **tiered volumetric charges** to consumption.
5. Add **fixed charge** and other configured fees (e.g. sewer surcharge).
6. Apply **tax** per tax rules.
7. Apply **credits / adjustments** applicable to the period.
8. Carry forward **arrears** into balance due (invoice shows current + overdue).
9. Set **due date** from billing policy (e.g. issue date + N days).
10. Persist line items so every bill is explainable and reprintable.

**Invariant:** Issued bills are immutable; corrections use credit/debit notes or cancel-and-reissue with audit trail.

---

## 7. User journeys (MVP)

### 7.1 Monthly billing
1. Readers submit/import readings for the period.
2. Billing officer runs exception review.
3. System generates draft bills.
4. Officer reviews totals and exceptions → issues bills.
5. Invoices printed/exported and distributed.
6. Cashiers post payments; balance updates.
7. Finance runs collection & aging reports.

### 7.2 Walk-in payment
1. Cashier searches account.
2. Sees outstanding bills and balance.
3. Accepts payment (full/partial).
4. System allocates payment and prints receipt.

### 7.3 Meter replacement
1. Field staff records final reading on old meter.
2. Installs new meter with opening reading.
3. System closes old meter, activates new meter, preserves consumption continuity for next bill.

---

## 8. Non-functional requirements

| Area | Requirement |
|------|-------------|
| **Accuracy** | Financial calculations must be deterministic and test-covered; rounding rules documented (e.g. 2 decimal places, banker’s or half-up — choose one). |
| **Performance** | Generate 50,000 draft bills in < 30 minutes (batch job acceptable). |
| **Availability** | 99.5% during business hours for MVP; higher for portal later. |
| **Security** | Encrypt data in transit (TLS); restrict PII; least-privilege roles. |
| **Auditability** | All money-affecting actions attributable to user + timestamp + reason. |
| **Localization** | Currency, date, language, tax labels configurable (default TBD by market). |
| **Units** | Primary consumption unit: cubic meters (m³). |
| **Backup** | Daily backups; tested restore procedure. |
| **Compliance** | Align with local utility billing / receipting / data protection rules (specify per deployment). |

---

## 9. Tech stack

**Decision:** TypeScript end-to-end. Single-organization deployment (not multi-tenant).

| Layer | Choice | Notes |
|-------|--------|--------|
| **Language** | TypeScript | Shared types across app and API where practical |
| **App framework** | **Next.js** (App Router) | Desktop-first back-office UI + API routes / server actions |
| **API style** | Next.js Route Handlers + domain services | Keep billing logic in a clear domain layer (not only in UI components) |
| **ORM / DB access** | **Prisma** | Typed models for accounts, meters, bills, payments, ledger |
| **Database** | **PostgreSQL** | Strong fit for financial records, constraints, reporting |
| **Auth & RBAC** | Auth.js (NextAuth) or Clerk + role/permission model | Enforce §5.10.1 roles: Admin, Billing, Reader, Cashier, Viewer (+ optional CSR) |
| **Validation** | **Zod** | Shared request/input schemas; tariff and payment payloads |
| **Background jobs** | **BullMQ** + Redis | Billing runs, CSV import, PDF batch generation |
| **PDF** | **PDFKit** or **@react-pdf/renderer** | Invoices and receipts |
| **Spreadsheets** | SheetJS (xlsx) or ExcelJS | Reading import/export, report export |
| **UI** | React + Tailwind CSS + accessible component library (e.g. shadcn/ui) | Fast internal-tool UI |
| **Testing** | Vitest + Playwright | Unit tests for tariff engine; E2E for billing/payment flows |
| **Hosting** | Single Node host or container (e.g. VPS / Railway / Fly / AWS) | One deployment per organization; Postgres + Redis alongside |

### 9.1 Architecture shape (MVP)

```
Next.js (TypeScript) — Admin UI
        │
        ▼
Domain services (billing, tariffs, payments, readings)
        │
        ├── PostgreSQL (Prisma)
        └── Redis + BullMQ (jobs → PDF / import / bill run)
```

### 9.2 Stack principles
- **Money logic is server-side only** (tariff calculation, bill issue, payment allocation).
- **Issued bills are immutable**; corrections via audited adjustments or cancel-and-reissue.
- **Deterministic billing tests** are mandatory before go-live (fixture tariff pack).
- Prefer one deployable app for MVP; extract a separate worker process if job load requires it.

### 9.3 Explicitly not chosen (for this product)
- Multi-tenant / SaaS tenancy layer
- Microservices for MVP
- PHP/Laravel (team preference is TypeScript end-to-end)

---

## 10. Integrations (phased)

| Integration | Phase | Notes |
|-------------|-------|-------|
| CSV/Excel import-export | MVP | Readings, customers, payments |
| PDF generation | MVP | Invoices & receipts |
| Accounting/GL export | Phase 2 | Journal summary by day |
| SMS / email gateway | Phase 2 | Reminders |
| Payment gateway / mobile money | Phase 2 | Online pay |
| Smart meter / AMI API | Phase 3 | Automated readings |
| Bank file reconciliation | Phase 2 | Lockbox / statement import |

---

## 11. UX requirements
- Desktop-first back-office (billing, cashier, admin).
- Fast account search on every main screen.
- Bill screen must show **line-item breakdown** a CSR can explain to a customer.
- Clear status badges: Draft / Issued / Partially Paid / Paid / Overdue / Cancelled.
- Mobile-friendly reading entry is Phase 2; MVP may be desktop + CSV.

---

## 12. Success metrics

| Metric | Target (first 6 months after go-live) |
|--------|----------------------------------------|
| Billing accuracy (disputed bills / total) | < 1% |
| Billing cycle duration (reading close → invoice issue) | ≤ 3 business days |
| % accounts billed on time each cycle | ≥ 98% |
| Collection efficiency (collected / billed) | Improve vs baseline (set per utility) |
| Time to post a walk-in payment | ≤ 1 minute |
| Missing-reading rate | Decreasing month over month |

---

## 13. Milestones

| Phase | Deliverable | Outcome |
|-------|-------------|---------|
| **Phase 0** | Discovery, tariff rules, sample data, rounding policy | Requirements locked |
| **Phase 1 – MVP** | Accounts, meters, readings, tariffs, billing, payments, reports | First live billing cycle |
| **Phase 2** | Notifications, online pay, disconnection, mobile reading | Higher collection & field efficiency |
| **Phase 3** | AMI integration, advanced analytics | Automation & scale |

---

## 14. Risks & mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Unclear / changing tariff rules | Wrong bills, distrust | Versioned tariffs + UAT with Finance before go-live |
| Dirty legacy meter data | Failed migration | Data cleanse + parallel run one cycle |
| Estimated reading abuse | Revenue leakage | Exception reports + approval thresholds |
| Cashier fraud | Loss | Receipts, dual control on voids, end-of-day cashier report |
| Rounding disputes | Customer complaints | Publish rounding policy on invoice |

---

## 15. Open questions
1. Target market / utility (municipality, private operator, estate)?
2. ~~Single organization or multi-tenant SaaS?~~ → **Decided: single-organization, not multi-tenant**
3. Mandatory sewer/sanitation billing linked to water?
4. Official invoice/receipt legal format requirements?
5. Online customer portal required at MVP or later?
6. ~~Preferred stack / hosting (cloud vs on-prem)?~~ → **Decided: TypeScript end-to-end (Next.js + Prisma + PostgreSQL + BullMQ)**. Hosting (cloud vs on-prem) still TBD.
7. Existing customer/meter data format for migration?
8. Exact tariff schedule and tax treatment for go-live?

---

## 16. Acceptance criteria (MVP launch)
- [ ] Can register customers, accounts, connections, and meters
- [ ] Can import/enter readings and compute consumption correctly
- [ ] Configurable tiered tariff produces correct sample bills (agreed test pack)
- [ ] Can issue invoices with PDF and unique numbers
- [ ] Can post full/partial payments and print receipts
- [ ] Account balance and aging match ledger
- [ ] Adjustments and bill cancel/reissue are audited
- [ ] Core reports exportable
- [ ] Roles enforce least privilege per §5.10.1 permission matrix (server-side)
- [ ] One full billing cycle completed in UAT with Finance sign-off

---

## 17. Appendix — Suggested invoice line items
- Previous reading / Current reading / Consumption (m³)
- Volumetric charge (per tier)
- Fixed charge
- Sewer/sanitation charge (if applicable)
- Tax
- Other fees
- Current charges subtotal
- Previous balance / arrears
- Credits
- **Total due** + due date

---

*End of PRD*
