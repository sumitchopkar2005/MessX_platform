# Interview guide

## Explain the system

MessX is a multi-tenant MERN application. React/Vite provides Super Admin, Owner, and Member experiences. Express mounts the API route groups, Mongoose models persist tenant and platform data, and Socket.IO delivers real-time notifications. The service worker precaches the application shell and media while leaving API responses out of Cache Storage.

## Discuss the implementation

- Express route assembly now lives in `server/src/app.js`, separate from database connection and server startup in `server/src/index.js`.
- The health endpoint reflects MongoDB connection readiness.
- Production startup requires a strong JWT secret, and demo seeding is blocked in production and restricted to explicit isolated local databases.
- Destructive reseeding requires an explicit environment flag.
- Payment review and receipt allocation use transactions and idempotency. Leave approval and its billing adjustment now share a transaction so failed adjustment cannot leave an approved-but-unadjusted request.
- The backend suite uses disposable MongoMemoryReplSet integration tests and currently has 108 passing test cases. Playwright verifies three panel workflows and application screenshots.
- Invalid JSON, null/non-object bodies, and non-finite financial inputs receive client errors. Error logs redact exception details and secrets.

## Be clear about limits

The test suite covers critical workflows and selected tenant boundaries, not every mutation in every route family. GitHub Actions run [#5](https://github.com/sumitchopkar2005/MessX_platform/actions/runs/51659446133) passed both CI jobs on the documentation commit; production deployment and live provider delivery are not claimed. See [testing report](TESTING_REPORT.md) and [known limitations](KNOWN_LIMITATIONS.md) for the evidence boundary. Independent understanding is for the candidate to demonstrate; use this guide to prepare an explanation in your own words.
