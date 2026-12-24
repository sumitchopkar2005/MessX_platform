# MessX Platform

MessX is a multi-tenant meal and mess operations platform built with the MERN stack. It gives mess owners and members one place to manage onboarding, billing, attendance, leave, menus, complaints, and notifications, while Super Admins manage the platform.

## The problem

Mess operators often coordinate member lists, recurring dues, payment proof, meal attendance, leave adjustments, and complaints through disconnected spreadsheets and chat threads. Those workflows make it difficult to see current balances, confirm who has paid, and keep each organization's records private.

## The solution

MessX connects these day-to-day workflows to tenant-scoped accounts and MongoDB records. Billing and payment updates that affect several records use MongoDB transactions. Members can submit payment evidence and see invoices; owners can review payments and issue receipts; platform staff can manage organizations and subscriptions.

## Features

### Super Admin panel

- Platform dashboard, organizations and accounts.
- Platform plans, subscriptions, payments, and revenue reporting.
- Support queue, communications, security settings, and audit-related operations.

### Mess Owner panel

- Member onboarding, invitations, plans, and member account management.
- Monthly invoice generation, invoice adjustment and waiver, payment review, receipt generation, and expenses.
- Attendance, leave review and billing adjustment, weekly menus, announcements, complaints, notifications, and support.

### Member panel

- Dashboard, invoices, payment submission and receipts.
- Meal attendance, leave requests, weekly menu, announcements, complaints, profile, and notifications.

### Platform capabilities

- Tenant-scoped REST API and role-based access controls.
- Idempotent payment submission and transactional payment approval/receipt issuance.
- Authenticated Socket.IO notifications and optional Firebase Cloud Messaging (FCM) web push.
- Protected file uploads, PDF receipts, and installable PWA.

## Technology stack

| Layer                | Technology                                                        |
| -------------------- | ----------------------------------------------------------------- |
| Frontend             | React 18, Vite, React Router, Tailwind CSS, Recharts, Workbox PWA |
| Backend              | Node.js 24.12+, Express 4, Mongoose 9, Socket.IO, JWT, PDFKit     |
| Database             | MongoDB replica set (transactions required for billing workflows) |
| Testing              | Node test runner, MongoMemoryReplSet, Playwright                  |
| Quality and delivery | ESLint, Prettier, Docker Compose, GitHub Actions                  |
| Optional providers   | Firebase Admin/FCM, SMTP, WhatsApp, Cloudinary                    |

MongoDB is the application's primary and only business database. Firebase is present for optional push notification delivery through FCM; it does not store members, invoices, payments, or other MessX application records. Core in-app notifications are stored in MongoDB and delivered in realtime through Socket.IO.

## Architecture

```mermaid
flowchart LR
  Browser[React panels and PWA] -->|REST + JWT| API[Express API]
  Browser <-->|Authenticated Socket.IO| API
  API --> Auth[Authentication and role checks]
  Auth --> Tenant[Tenant-scoped route handlers]
  Tenant --> Services[Billing, notification, upload services]
  Services --> Mongo[(MongoDB replica set)]
  Services -. optional web push .-> FCM[Firebase Cloud Messaging]
  Services -. optional email .-> SMTP[SMTP provider]
  Services -. optional media .-> Cloudinary[Cloudinary]
```

The client entry and lazy role routes are in `client/src/App.jsx`. `server/src/app.js` assembles Express middleware and route families; `server/src/index.js` connects the database and starts the API, realtime service, and configured jobs. Payment approval, receipt sequence allocation, invoice changes, credit changes, and approved leave adjustments rely on replica-set transactions.

See [architecture documentation](docs/ARCHITECTURE.md), [API contract](docs/openapi.yaml), and [tenant isolation matrix](docs/TENANT_ISOLATION_MATRIX.md).

## Data model overview

- **User** belongs to a **Mess** as owner or member; member records can reference a **Plan**.
- **Invoice** belongs to one mess and member, and records period, charges, discounts, leave adjustments, credits, paid amount, and status.
- **Payment** references a member, mess, and invoice; approval creates a unique receipt through a transactional **Counter** update.
- **Leave** belongs to a member and mess; approval can adjust an invoice or credit balance.
- **MealRecord**, **Menu**, **Complaint**, **Announcement**, **Expense**, **Invitation**, **Notification**, and **SupportTicket** carry tenant or user ownership.
- **PlatformPlan**, **PlatformSubscription**, **PlatformPayment**, and related platform models support Super Admin billing and operations.

## Main workflows

1. Owner creates a member invitation; the invited member accepts it and joins the owner's mess.
2. Owner assigns a plan and generates monthly invoices. Available member credit and approved leave adjustments are applied transactionally.
3. Member submits an idempotent payment request against their own invoice. Owner review atomically updates payment, invoice balance, credit, and receipt number.
4. Members record meals and submit leave requests. Owner leave approval and its invoice or credit adjustment commit together.
5. Owner publishes menus and handles complaints; tenant-owned data remains scoped to the authenticated mess.

## Repository layout

```text
client/                 React app, panel pages, Playwright configuration and tests
server/                 Express API, Mongoose models, services and automated tests
docs/                   Architecture, API, security matrix and verification reports
docs/screenshots/       CodeZero evidence and isolated application screenshots
.github/workflows/      CI workflow
docker-compose.yml      Local MongoDB replica set, API, and client services
```

## Prerequisites and local setup

- Node.js 24.12 or newer and npm.
- MongoDB configured as a replica set for local backend use. Docker Compose provides a local replica set.
- Chromium for Playwright (`npx playwright install chromium` from `client`, if not already installed).

Install and configure:

```powershell
Copy-Item .env.example .env
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

Set a unique random `JWT_SECRET` in both the root `.env` (Compose) and `server/.env` (direct API run). Set the local Mongo replica-set URI in `server/.env` when running outside Compose. Keep provider credentials blank unless the integration is intentionally configured. `client/.env` defaults to the local API and disables demo login helpers.

Install dependencies and run in separate terminals:

```powershell
cd server
npm ci
npm run dev
```

```powershell
cd client
npm ci
npm run dev
```

Or use the root `npm run dev` script to start both services. Check `/api/health` for API and database readiness.

## Safe demo seed

The seed process is restricted to a dedicated local disposable database. It refuses production mode, non-local MongoDB URIs, database names without a `demo`, `test`, or `e2e` marker, and runs without both explicit opt-in flags. For example, use a local Mongo replica set and configure `NODE_ENV=development`, `MONGODB_URI=mongodb://127.0.0.1:27017/messx-demo?replicaSet=rs0`, `MONGODB_DB_NAME=messx-demo`, `MESSX_DEMO_MODE=true`, `MESSX_DEMO_ISOLATED=true`, and a new `JWT_SECRET`. Set `DEMO_SUPERADMIN_PASSWORD` locally. Then run `npm run seed` from `server`.

The seed command omits credentials from logs. For local-only quick-fill controls, set `VITE_ENABLE_DEMO_LOGIN=true` in `client/.env` after seeding this disposable database. Do not enable this setting for a hosted build. Forced reseeding deletes demo collections and additionally requires `MESSX_ALLOW_DESTRUCTIVE_SEED=true`; do not use it with shared or production data.

## Docker Compose

After setting a unique `JWT_SECRET` in the root `.env`:

```powershell
docker compose up --build -d
docker compose ps
```

The Compose database is a local single-node replica set. The API and client have health checks; the API health endpoint reports database readiness. To stop local containers, use `docker compose down` (add `-v` only when intentionally removing the local database volume).

## Testing and current verification

From `server`, run `npm test`, `npm run lint`, `npm run format:check`, and `npm audit --audit-level=moderate`. The test suite uses an isolated MongoMemoryReplSet. From `client`, run `npm run lint`, `npm run format:check`, `npm run build`, and `npm run test:e2e`. Playwright starts its own disposable Mongo replica-set API and Vite app with test-only accounts.

Latest local verification recorded for this review:

- Backend: **108 passed, 0 failed, 0 skipped** (Node test runner, including database integration cases).
- Playwright: **4 passed, 0 failed, 0 skipped**, including Super Admin, Mess Owner, Member, and application screenshot capture.
- Frontend production build: passed; entry JavaScript is **379.87 kB (120.23 kB gzip)**. Prior recorded pre-splitting entry was **1,187.18 kB (309 kB gzip)**.
- Backend/frontend lint and formatting: verified in the current review; dependency audits and Docker evidence are detailed in [testing report](docs/TESTING_REPORT.md).
- GitHub Actions run [#4](https://github.com/sumitchopkar2005/MessX_platform/actions/runs/51657766440) passed for the application changes. Run [#5](https://github.com/sumitchopkar2005/MessX_platform/actions/runs/51659446133) also passed on the documentation commit, including both CI jobs.

These tests verify the listed workflows and route families; they do not certify every API mutation or external provider delivery. See [testing report](docs/TESTING_REPORT.md) and [known limitations](docs/KNOWN_LIMITATIONS.md).

## Application screenshots

These screenshots were captured from the local Playwright app using isolated E2E data. They are not production customer data.

### Super Admin Dashboard

![Super Admin dashboard](docs/screenshots/application/super-admin-dashboard.png)

### Mess Owner Dashboard

![Mess Owner dashboard](docs/screenshots/application/mess-owner-dashboard.png)

### Member Dashboard

![Member dashboard](docs/screenshots/application/member-dashboard.png)

Additional captures: [login](docs/screenshots/application/login.png), [organization management](docs/screenshots/application/super-admin-organizations.png), [member management](docs/screenshots/application/member-management.png), [billing and payment verification](docs/screenshots/application/billing-payments.png), [attendance](docs/screenshots/application/attendance-management.png), [leave](docs/screenshots/application/leave-management.png), [weekly menu](docs/screenshots/application/weekly-menu.png), and [mobile member interface](docs/screenshots/application/member-mobile.png).

## AI development experience: CodeZero

CodeZero assisted the assessment through architecture analysis, validation/security planning, MongoDB workflow analysis, test debugging, and documentation/CI improvements. Five selected activities are summarized below; later Codex work is identified separately in the [detailed activity record](docs/CODE0_EXPERIENCE.md).

| Development Activity                                | CodeZero Assistance                                                               | Verification and Outcome                                                                                                                                         | Evidence                                                                                                         |
| --------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Application Architecture and Codebase Understanding | Mapped the MERN structure, roles, tenant scope, models, and billing flow.         | Read-only activity; later integration tests verified selected architecture and billing behavior.                                                                 | [Screenshots 1](docs/screenshots/codezero/activity-01-01.png), [2](docs/screenshots/codezero/activity-01-02.png) |
| REST API Security and Validation Improvements       | Identified null-body and non-finite money risks; supplied an implementation plan. | Follow-up Codex changes added guards and regression tests; backend suite now passes 108 tests.                                                                   | [Finding](docs/screenshots/codezero/activity-02-01.png), [plan](docs/screenshots/codezero/activity-02-02.png)    |
| MongoDB Integration and Transaction Reliability     | Found leave approval could persist before billing adjustment completed.           | Follow-up Codex transaction fix is covered by concurrent approval and rollback integration tests.                                                                | [Evidence](docs/screenshots/codezero/activity-03-01.png)                                                         |
| Automated Testing and Debugging                     | Reported backend test results and investigated a Vite/esbuild access denial.      | Later authorized local run passed all 4 Playwright tests and production build.                                                                                   | [Evidence](docs/screenshots/codezero/activity-04-01.png)                                                         |
| Code Quality, API Documentation and CI Improvements | Corrected OpenAPI details, architecture/testing docs, and CI permissions.         | Local checks passed; GitHub Actions run [#4](https://github.com/sumitchopkar2005/MessX_platform/actions/runs/51657766440) passed both backend and frontend jobs. | [First](docs/screenshots/codezero/activity-05-01.png), [final](docs/screenshots/codezero/activity-05-02.png)     |

Browse the [complete CodeZero screenshot gallery](docs/screenshots/README.md#codezero-evidence) and [full activity record](docs/CODE0_EXPERIENCE.md).

## Documentation

- [OpenAPI contract](docs/openapi.yaml)
- [Architecture](docs/ARCHITECTURE.md)
- [Tenant isolation matrix](docs/TENANT_ISOLATION_MATRIX.md)
- [Implementation report](docs/IMPLEMENTATION_REPORT.md)
- [Testing report](docs/TESTING_REPORT.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Final submission assessment](docs/FINAL_SUBMISSION_REPORT.md)

## Known limitations

- GitHub Actions run [#5](https://github.com/sumitchopkar2005/MessX_platform/actions/runs/51659446133) passed for the final documentation commit. Hosted deployment has not been performed.
- SMTP, WhatsApp, Firebase FCM, and Cloudinary delivery require provider credentials and have not been verified against live providers.
- The tenant matrix records exact tested routes; exhaustive mutation-level authorization coverage remains open.
- Rotate the local database credential that was accidentally exposed in an earlier diagnostic before reusing it. Rotation cannot be performed or confirmed from this repository session.
