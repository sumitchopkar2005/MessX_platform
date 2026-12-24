# Testing report

## Fresh verification in this review

- Backend `npm test`: **94 passed, 0 failed, 0 skipped**. The run included the disposable MongoMemoryReplSet integration suite.
- Backend `npm run lint` and `npm run format:check`: passed.
- Frontend `npm run lint` and `npm run format:check`: passed.
- Documentation and workflow formatting check (`npm exec prettier -- --check ../docs/openapi.yaml ../docs/TESTING_REPORT.md ../docs/KNOWN_LIMITATIONS.md ../.github/workflows/ci.yml` from `server`): passed after formatting `docs/openapi.yaml`.
- Frontend `npm run build`: **blocked before Vite loaded the config**. esbuild reported `Cannot read directory "../../../..": Access is denied` and could not resolve `client/vite.config.js`. This is an execution-environment access failure; it does not establish a source build failure or success.
- Playwright `npm run test:e2e`: **blocked before test collection** by the same Vite/esbuild parent-directory access denial. No browser tests ran in this review. An elevated attempt failed to start in the local execution helper, so it produced no additional test evidence.
- The earlier recorded Playwright result of **3 passed, 0 failed, 0 skipped** remains prior evidence only; it was not reproduced in this review.

## Executed verification

- Runtime: **Node.js 24.12.0 / npm 11.6.2** through the final clean-install, lint, test, build, and Playwright checks.
- Backend clean install: `npm ci` completed from the repaired lockfile (467 packages; 0 audit findings). The frontend CI reproduction installed 648 client packages and then 467 backend packages through `npm ci --prefix ../server`.
- Backend `npm test`: **94 passed, 0 failed, 0 skipped**. This includes HTTP/unit coverage plus a disposable MongoMemoryReplSet integration suite. The integration database is `messx_integration`; it uses separate Alpha and Beta owner/member fixtures and never reads `server/.env` or an external Mongo URI.
- Backend `npm run lint`, `npm run format:check`, and `npm audit --audit-level=moderate`: passed; zero advisories.
- Frontend clean install: `npm ci` passed. Frontend `npm run lint`, `npm run format:check`, `npm run build`, and `npm audit --audit-level=moderate`: passed; zero advisories.
- Production bundle entry: **379.23 kB (120.04 kB gzip)**. Recorded pre-splitting entry: 1,187.18 kB (309 kB gzip), approximately 68% smaller. Largest Recharts chunk: 398.81 kB (109.61 kB gzip).
- Playwright: **3 passed, 0 failed, 0 skipped** on Node 24.12. Tests automatically start a separate disposable MongoMemoryReplSet API and Vite frontend. They cover seeded role logins and real UI/API workflows.
- Backend Docker image and frontend Docker image both built. MongoDB, API, and client Compose containers started; `mongo` and `server` report healthy, the client responds, and `http://127.0.0.1:8080/api/health` returned `ok: true, database: ready`.
- `docker compose --env-file .env.example config --quiet`: passed.
- OpenAPI YAML parsed through Prettier's YAML parser; docs were formatted.
- `git diff --check`: passed after documentation edits. Prettier parsed and checked the OpenAPI, documentation, and GitHub Actions YAML files.

## MongoDB integration evidence

The replica-set integration suite confirms database readiness and two-tenant fixtures; duplicate payment request replay and payload mismatch rejection; concurrent approval of separate payments and repeated concurrent approval of the same payment; two concurrent payments against one invoice; concurrent invoice generation and one-time credit use; invoice adjustments, waiver, credit balances, and cross-tenant mutation denial; concurrent leave approval credit applied once; unique receipt sequence; PDF receipt response; transaction rollback after a missing member; manual invoice generation; and tenant-scoped reads/writes for payments, invoices, attendance, leaves, menus, complaints, members, plans, invitations, announcements, expenses, support, and notifications.

See [TENANT_ISOLATION_MATRIX.md](TENANT_ISOLATION_MATRIX.md) for the exact route-family assertions and the untested ID-mutation surfaces. Passing these tests does not certify every protected route or every edge case.

## Playwright workflow evidence

- **Super Admin:** logged in; opened organization, subscription, and support pages containing seeded records; queried their API results.
- **Mess Owner:** created and persisted a member invitation; approved a seeded payment and confirmed receipt issuance; saved attendance; approved a leave; published a menu; and viewed the seeded complaint.
- **Member:** logged in and opened dashboard/invoice views; submitted a payment; marked attendance and confirmed persisted totals; submitted leave and complaint requests and confirmed persisted API records.

The browser assertions checked API responses, MongoDB-backed records, and uncaught page errors. These tests exercise critical workflows, not every panel action.

## Remaining verification limits

- The frontend E2E job now runs `npm ci --prefix ../server` before Playwright so its API fixture can resolve Mongoose. That exact clean-install sequence passed locally. GitHub Actions YAML and jobs are configured, but the workflow was not run remotely because GitHub CLI (`gh`) is not installed in this workspace.
- The OpenAPI document covers the primary field-level contracts and tested workflows. It is not exhaustive for all Super Admin CRUD/security/communications, full invoice mutation, upload, or webhook operations.
- Provider delivery (SMTP, WhatsApp, FCM, Cloudinary), hosted deployment, and production readiness were not tested.
- A local credential incident is documented in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). Rotate the exposed local database credential before reuse.
