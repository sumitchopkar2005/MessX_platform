# Interview guide

## Explain the system

MessX is a multi-tenant MERN application. React/Vite provides Super Admin, Owner, and Member experiences. Express mounts the API route groups, Mongoose models persist tenant and platform data, and Socket.IO delivers real-time notifications. The service worker precaches the application shell and media while leaving API responses out of Cache Storage.

## Discuss this change

- Express route assembly now lives in `server/src/app.js`, separate from database connection and server startup in `server/src/index.js`.
- The health endpoint reflects MongoDB connection readiness.
- Production startup requires a longer JWT secret, and demo seeding is blocked in production.
- Destructive reseeding requires an explicit environment flag.
- Five Node built-in HTTP tests cover basic service responses and middleware behavior.

## Be clear about limits

The five tests are not workflow coverage. Payment approval concurrency and tenant isolation still need database-backed tests. A successful frontend build does not prove that every panel action works. The production bundle also has a large-chunk warning. Do not claim these areas have been fully verified.
