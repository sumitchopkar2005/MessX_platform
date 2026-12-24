# MessX Platform

MessX is a MERN mess management application with Super Admin, Mess Owner, and Member workspaces. Existing flows cover tenant and account management, plans, invoices and payment review, attendance, leave, menus, complaints, invitations, notifications, support, and platform operations.

## Local setup

1. Install Node.js 24.12 or newer for the current Firebase client SDK and MongoDB (or prepare an isolated MongoDB Atlas database).
2. Copy `server/.env.example` to `server/.env` and configure `MONGODB_URI` and a unique `JWT_SECRET` of at least 32 characters. Configure `CLIENT_URL` for the frontend origin.
3. Copy `client/.env.example` to `client/.env` if the API is not at the documented local default.
4. Install dependencies in `server` and `client` with `npm install`.
5. Start the API with `npm run dev` in `server`, then start Vite with `npm run dev` in `client`. The repository root also has `npm run dev` to start both.

Demo data is intended for an isolated development database. The seed script refuses to run in production. Reseeding with `--force` additionally requires `MESSX_ALLOW_DESTRUCTIVE_SEED=true`; that operation deletes application collections in the configured database.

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
