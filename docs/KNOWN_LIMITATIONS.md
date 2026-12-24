# Known limitations and blockers

- **Exhaustive authorization matrix:** Two-tenant tests cover the listed API families and high-impact mutations, but not every ID-based mutation, upload path, Super Admin route, or provider callback. See [TENANT_ISOLATION_MATRIX.md](TENANT_ISOLATION_MATRIX.md) for exact assertions.
- **OpenAPI detail:** Every major route family is represented, but some Super Admin/provider operations still use generic body schemas. A dedicated OpenAPI schema linter is not part of the current checks.
- **Remote CI:** The latest existing [GitHub Actions run](https://github.com/sumitchopkar2005/MessX_platform/actions/runs/51651094657) had a passing frontend job and a backend formatting failure. Six formatting issues are now fixed and pass locally, but these working-tree changes have not been pushed and rerun remotely.
- **Providers and deployment:** No production deployment or live SMTP, WhatsApp, Firebase FCM, or Cloudinary delivery was tested. Those paths require provider credentials.
- **Credential rotation:** A local MongoDB credential was exposed in an earlier diagnostic error. It requires manual rotation by the account owner. No rotation is claimed. The local `.env` is ignored and should not be committed.

Latest local backend and Playwright counts, build, quality checks, and historical-result boundaries are in [TESTING_REPORT.md](TESTING_REPORT.md).
