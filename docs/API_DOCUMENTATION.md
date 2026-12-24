# API documentation

The machine-readable contract is [openapi.yaml](openapi.yaml) (OpenAPI 3.1). It documents the implemented route families, role/scope behavior, and field-level contracts for core auth, member, invite, billing, payment, attendance, leave, menu, complaint, expense, notification, support, webhook, upload, and Super Admin operations.

All protected requests send `Authorization: Bearer <JWT>`. Member payment submission additionally requires `Idempotency-Key` (1–128 characters). MongoDB transaction support is required for payment review. Errors use JSON with a `message` string.

## Route source map

| Prefix                                                  | Route module                              | Main behavior                                                 |
| ------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------- |
| `/api/auth`                                             | `server/src/routes/auth.routes.js`        | Registration, login, current user, profile and password       |
| `/api/mess`, `/api/plans`, `/api/members`               | Corresponding files                       | Current mess configuration, owner plans and member records    |
| `/api/invitations`                                      | `server/src/routes/invitations.routes.js` | Owner invitations and public token acceptance                 |
| `/api/billing`, `/api/payments`                         | Corresponding files                       | Invoice listing/generation and payment submit/review/receipts |
| `/api/meals`, `/api/leaves`                             | Corresponding files                       | Attendance and leave requests/reviews                         |
| `/api/menu`, `/api/expenses`, `/api/announcements`      | Corresponding files                       | Tenant operations                                             |
| `/api/complaints`, `/api/notifications`, `/api/support` | Corresponding files                       | Tenant/member conversations and notifications                 |
| `/api/admin/*`                                          | `server/src/routes/admin/`                | Super Admin operations                                        |
| `/api/uploads`, `/api/webhooks/whatsapp`                | Corresponding files                       | Upload and provider callback endpoints                        |

## Payment guarantees

Same member, idempotency key, and payload returns the persisted payment; a different payload under that key returns 409. Approval/rejection transitions only pending payments. Approval transactionally updates invoice paid amount, member advance credit, payment status, and per-mess yearly receipt counter. Repeating the same terminal review is a replay and does not apply money twice.

Leave approval similarly commits the approved status, invoice adjustment or member credit, and adjustment-applied marker within one MongoDB transaction. A concurrent repeat cannot apply the adjustment twice; if a financial write fails, the pending leave remains pending for a safe retry.

Malformed JSON, null/array/primitive JSON request bodies, and invalid/non-finite monetary values return HTTP 400. The API does not return raw database error messages for server failures.

## Contract and test scope

All route families are represented. Some Super Admin mutation bodies and select provider/integration details remain generic or incomplete: inspect the linked server route modules for exact request fields when an operation is marked with `additionalProperties: true`. The OpenAPI file is parsed and formatted in local checks but is not currently validated by a dedicated OpenAPI schema linter. Executed tenant assertions and known coverage gaps are in [TENANT_ISOLATION_MATRIX.md](TENANT_ISOLATION_MATRIX.md); workflow evidence is in [TESTING_REPORT.md](TESTING_REPORT.md).
