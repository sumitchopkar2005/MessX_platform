# Testing and verification report

## Latest verification in this review

- Backend `npm test`: **108 passed, 0 failed, 0 skipped**. This includes the disposable MongoMemoryReplSet suite and regression cases for malformed/null bodies, invalid monetary input, leave adjustment rollback, tenant scope, and billing concurrency.
- Frontend `npm run test:e2e`: **4 passed, 0 failed, 0 skipped**. Super Admin, Mess Owner, and Member workflows passed; the fourth test captured application screenshots using isolated test data.
- Frontend `npm run build`: passed in an authorized elevated local run. Vite 6.4.6 transformed 2,158 modules; the app entry is 379.87 kB (120.23 kB gzip). The earlier parent-directory access denial is cleared in this execution environment.
- Node.js 24.12.0 was used to rerun the backend suite, frontend production build, and Playwright suite; the client requirement is `>=24.12.0`.
- The six backend Prettier failures from the previous GitHub run were fixed in `server/src/app.js`, `server/src/middleware/error.js`, `server/src/routes/admin/billing.routes.js`, `server/src/routes/leaves.routes.js`, `server/src/utils/helpers.js`, and `server/test/database.integration.test.js`; backend `format:check` passes.
- Backend/frontend lint and formatting checks passed. Both `npm audit --audit-level=moderate` commands reported **0 vulnerabilities**.
- Docker Compose config validation passed. Backend and frontend images built; MongoDB, API, and client containers are healthy. `http://127.0.0.1:8080/api/health` returned `ok: true` and `database: ready`.
- Local README/documentation links: **0 missing**. README embeds exactly three application dashboard screenshots; all 11 application screenshot files and all 8 CodeZero evidence files exist.

## Database integration evidence

The backend integration tests create an ephemeral MongoDB replica set with WiredTiger and connect only to `messx_integration`. They create separate Alpha and Beta organization/owner/member fixtures. The suite does not read `.env` files or use an external database URI. It verifies payment idempotency, concurrent approvals, unique receipts, invoice payment/adjustment/waiver, credits, invoice generation, leave approval idempotency, and simulated leave credit-write failure rollback. Tenant assertions cover the route families shown in [TENANT_ISOLATION_MATRIX.md](TENANT_ISOLATION_MATRIX.md).

Playwright starts a separate disposable replica-set API database (`messx_playwright_isolated`) with fixed test-only accounts, plus Vite. Browser tests assert UI actions, API results, persisted records, and absence of uncaught page errors. Screenshot artifacts are in [docs/screenshots/application](screenshots/README.md).

## Playwright workflows

- **Super Admin:** dashboard, organizations, subscriptions, and support using seeded records.
- **Mess Owner:** member invitation, billing/payment approval and receipt, attendance, leave approval, menu, and complaint views.
- **Member:** dashboard/invoice, payment submission, attendance, leave, and complaint actions.
- **Screenshot capture:** login, all three role dashboards, organizations, members, billing, attendance, leave, menu, and responsive mobile dashboard.

## Prior evidence and execution limits

Earlier reports recorded 94 backend and 3 Playwright passes. Those counts are historical and have been superseded by the latest 108 backend and 4 Playwright passes above. During an earlier sandboxed run, Vite/esbuild could not read a repository parent directory; an authorized elevated local build and Playwright run subsequently passed. This was an environment access issue, not a source failure.

During development, the first new body-validation regression run reported 103 passed / 4 failed due to response-message assertions; the next rollback-test run reported 106 passed / 1 failed due to fixture setup. The assertions and fixture were corrected. The final backend rerun had 108 passed / 0 failed / 0 skipped. A sandboxed npm audit attempt could not reach the registry; the elevated audits completed and each reported zero vulnerabilities.

Historical context: [GitHub Actions run 3](https://github.com/sumitchopkar2005/MessX_platform/actions/runs/51651094657) passed the frontend job and failed backend `npm run format:check` on six files. Those formatting issues were fixed. [Run 4](https://github.com/sumitchopkar2005/MessX_platform/actions/runs/51657766440) passed both backend and frontend jobs on application commit `317a91ea09670182d5208eee06a0dd9fce0cb78a`, including 108 backend tests, 4 Playwright tests, build, lint, formatting, and dependency audits. [Run 5](https://github.com/sumitchopkar2005/MessX_platform/actions/runs/51659446133) then passed both jobs on documentation commit `c8a9de92786404e460b319af9464c8cdfe86143e`. External provider delivery and hosted production deployment are not verified.

## Commands

Run from their respective directories:

```text
server: npm ci; npm test; npm run lint; npm run format:check; npm audit --audit-level=moderate
client: npm ci; npm run lint; npm run format:check; npm run build; npm run test:e2e; npm audit --audit-level=moderate
root: docker compose --env-file .env.example config --quiet
```

## Security boundary

No test writes to production data. The test fixtures have `.test` email domains and use in-memory replica sets. The local credential accidentally exposed in an earlier diagnostic requires manual rotation by the account owner; rotation is not claimed here.
