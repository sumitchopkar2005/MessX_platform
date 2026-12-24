# Deployment notes

No deployment target or production database was supplied, and no deployment was performed as part of this task.

## Required configuration

- Set `NODE_ENV=production`, `MONGODB_URI`, a database name if needed, `JWT_SECRET` (32 or more characters), and `CLIENT_URL` to the deployed frontend origin.
- Configure provider credentials only for integrations that will be used. Keep secrets in the hosting provider's secret store, not in source control or frontend variables.
- Build the frontend in `client` with `npm run build`; serve the generated `dist` directory from a static host configured for SPA fallback.
- Start the API from `server` with `npm start`. Ensure the host supports long-lived Socket.IO connections and forwards the configured port.
- Configure health monitoring against `/api/health`; it returns 200 only after MongoDB is connected.

Do not run the demo seed against a production database. The application now rejects production seeding. Destructive `--force` reseeding also requires an explicit environment flag and should only target disposable development data.

## Container and CI path

The repository includes root `docker-compose.yml`, `server/Dockerfile`, and `client/Dockerfile`. Compose configuration, both image builds, service startup, and local readiness were verified in this workspace. MongoDB and the API reported healthy, and the client proxy returned `database: ready`. The Mongo initializer runs as a one-shot service and initializes the single-node replica set required for payment transactions.

```sh
docker compose --env-file .env.example config
docker compose --env-file .env.example up --build
```

GitHub Actions is configured in `.github/workflows/ci.yml` for Node 24.12, dependency audit, lint, formatting, backend tests, frontend build, and Playwright. It was not run on GitHub because no authenticated GitHub CLI session was available. Locally, the backend integration tests and Playwright tests create their own disposable MongoDB replica sets and require no `TEST_MONGODB_URI` or role credentials.

No cloud deployment, Atlas deployment, or live provider delivery was performed.
