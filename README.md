# MessX Platform

## Problem and purpose

Mess and meal-plan operators often coordinate subscriptions, monthly billing, payment proof, attendance, leave, menus, and member complaints across spreadsheets and chat. MessX brings these day-to-day workflows into one tenant-scoped application. Each organization (a “mess”) has its own owner and members; Super Admin manages the platform.

## Features

- **Super Admin:** organization and account management, platform subscriptions and billing, communications, security, and support queue.
- **Mess Owner:** member onboarding and invitations, plans, invoice generation and adjustment, payment approval and receipts, attendance, leave decisions, menus, expenses, announcements, complaints, and support.
- **Member:** dashboard, invoices and payment submission, receipts, meal attendance, leave requests, menus, announcements, and complaints.
- **Platform:** tenant-scoped API, notifications, Socket.IO, PDF billing documents, protected uploads, and installable PWA.

## Technology stack

- React 18, Vite, React Router, Tailwind CSS, Recharts, Workbox PWA, Playwright.
- Node.js 24.12+, Express 4, Mongoose 9, MongoDB replica set, Socket.IO, JWT, PDFKit.
- Docker Compose for local services; GitHub Actions for dependency, quality, build, and test checks.

## Architecture

The React client calls an Express JSON API and authenticated Socket.IO service. Express route modules enforce role and tenant scope, then use Mongoose models and billing/notification services. MongoDB stores tenant data; payment review and multi-document billing updates require replica-set transactions. `server/src/app.js` assembles the API, `server/src/index.js` connects MongoDB and starts jobs/realtime, and `client/src/App.jsx` defines lazy-loaded role routes. See [architecture notes](docs/ARCHITECTURE.md) and the [OpenAPI contract](docs/openapi.yaml).

## Local setup

1. Install Node.js 24.12 or newer for the current Firebase client SDK and MongoDB (or prepare an isolated MongoDB Atlas database).
2. Copy `server/.env.example` to `server/.env` and configure `MONGODB_URI` and a unique `JWT_SECRET` of at least 32 characters. Configure `CLIENT_URL` for the frontend origin.
3. Copy `client/.env.example` to `client/.env` if the API is not at the documented local default.
4. Install dependencies in `server` and `client` with `npm install`.
5. Start the API with `npm run dev` in `server`, then start Vite with `npm run dev` in `client`. The repository root also has `npm run dev` to start both.

### Safe demo seed

Use a disposable **local MongoDB replica set** and database named with `demo`, `test`, or `e2e` (for example `messx-demo`). Do not point this at a shared or production database. In `server/.env`, set `NODE_ENV=development`, `MONGODB_URI=mongodb://127.0.0.1:27017/messx-demo?replicaSet=rs0`, `MONGODB_DB_NAME=messx-demo`, `MESSX_DEMO_MODE=true`, `MESSX_DEMO_ISOLATED=true`, and a unique `JWT_SECRET` of at least 32 characters. Set `DEMO_SUPERADMIN_PASSWORD` to a strong local-only password. Then run `npm run seed` from `server`.

The seed command refuses non-local MongoDB URIs, production mode, missing opt-in flags, and database names without a demo/test/e2e marker. It does not print account credentials. To show the prefilled demo account buttons, set `VITE_ENABLE_DEMO_LOGIN=true` in `client/.env` **only for this isolated local setup**; it defaults to false. Never enable that flag in a hosted build. `npm run seed -- --force` deletes seeded application collections and additionally requires `MESSX_ALLOW_DESTRUCTIVE_SEED=true`.

## Docker Compose

Copy the root `.env.example` to `.env`, set a unique `JWT_SECRET`, then run `docker compose up --build`. The Compose MongoDB instance starts as a single-node replica set because payment review uses multi-document transactions. Its database volume is local development data; configure Atlas separately for hosted environments.

## Verification commands

- Frontend production bundle: `npm run build` in `client`.
- Backend HTTP tests: `npm test` in `server`.
- Backend startup: `npm start` in `server` (requires MongoDB and a valid JWT secret).
- Lint: `npm run lint` in either `server` or `client`.
- MongoDB integration tests: included in `npm test` in `server`; they start a disposable MongoMemoryReplSet and never read application environment files.
- Playwright workflows: `npm run test:e2e` in `client`; Playwright automatically starts the isolated replica-set API, creates disposable Super Admin/Owner/Member accounts and fixtures, and starts Vite. No account credentials or external database URI are needed. Install Chromium once with `npx playwright install chromium` if the browser is not present.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md), and [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) for current evidence and scope.
The field-level API contract is [docs/openapi.yaml](docs/openapi.yaml); tenant assertions are listed in [docs/TENANT_ISOLATION_MATRIX.md](docs/TENANT_ISOLATION_MATRIX.md).
