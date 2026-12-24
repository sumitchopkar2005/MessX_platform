# API documentation

The machine-readable contract is [openapi.yaml](openapi.yaml) (OpenAPI 3.1). It documents field-level requests and role/scope behavior for the primary authentication, tenant, payment, billing, attendance, leave, menu, complaint, and Super Admin list operations.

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

## Contract and test scope

OpenAPI covers the primary fields and route behavior but is not yet exhaustive for all Admin CRUD/communications/security endpoints, all billing mutation endpoints, upload metadata, and provider webhook signatures. Verify the authoritative implementation in the route module before building a client for an endpoint that is not represented in the contract. Executed tenant assertions and known coverage gaps are in [TENANT_ISOLATION_MATRIX.md](TENANT_ISOLATION_MATRIX.md); workflow evidence is in [TESTING_REPORT.md](TESTING_REPORT.md).
