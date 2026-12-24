# Architecture

## Runtime shape

```text
React + Vite + Workbox PWA
          │ REST / Socket.IO
          ▼
Express app (src/app.js) ── HTTP and Socket.IO startup (src/index.js)
          │
          ├── route modules ── services ── Mongoose models
          └── MongoDB
```

`server/src/app.js` assembles middleware, health checks, and route modules. `server/src/index.js` connects MongoDB, starts schedulers, configures the Socket.IO JWT handshake, and owns server lifecycle. Authentication reads the current user from MongoDB and applies tenant status checks. Owner-facing data routes generally scope queries by `req.user.mess`; member routes scope to the authenticated member.

The PWA precaches its application shell and caches uploaded media. API responses are excluded from Cache Storage because they may contain authenticated tenant data. The service worker removes the legacy `messx-api` cache during activation. Payment review and leave approval with invoice/credit adjustments rely on MongoDB transactions, and the Compose database is configured as a single-node replica set for local development.

## Main route groups

| Prefix                                                                | Responsibility                                             |
| --------------------------------------------------------------------- | ---------------------------------------------------------- |
| `/api/auth`                                                           | Registration, login, profile, token and channel operations |
| `/api/mess`, `/api/plans`, `/api/members`, `/api/invitations`         | Tenant and member administration                           |
| `/api/billing`, `/api/payments`, `/api/meals`, `/api/leaves`          | Core member operations                                     |
| `/api/menu`, `/api/expenses`, `/api/complaints`, `/api/announcements` | Owner and member workspace flows                           |
| `/api/notifications`, `/api/uploads`, `/api/support`                  | Shared services                                            |
| `/api/admin/*`                                                        | Platform administration                                    |

This is a route inventory, not a complete endpoint contract. See the route files under `server/src/routes` for implemented request and response shapes.

## Payment consistency

Member payment submissions require an idempotency key. A partial unique member/key index stores one payment, while a request fingerprint prevents changed-payload reuse. Owner review transitions only a pending payment inside a MongoDB transaction. The same transaction updates invoice totals, member advance credit, payment status, and a per-mess yearly receipt counter. Repeated reviews are idempotent. Standalone MongoDB is not sufficient; use a replica set or Atlas.

## Verification topology

`server/test/database.integration.test.js` starts a fresh single-node wiredTiger MongoMemoryReplSet, creates two isolated mess fixtures, runs HTTP requests against the Express app, and stops the database after the suite. It does not read `.env` files or connect to a user-provided database. `server/test/e2e-server.js` independently seeds disposable role accounts in a separate in-memory replica set for the Playwright run. Details and route-family limits are in `docs/TENANT_ISOLATION_MATRIX.md` and `docs/TESTING_REPORT.md`.

The OpenAPI 3.1 contract is `docs/openapi.yaml` and includes the administrative and provider route families. Some request and response schemas remain generic, so use the route implementations as the source of truth for those details; see `docs/KNOWN_LIMITATIONS.md` for the current coverage boundary.
