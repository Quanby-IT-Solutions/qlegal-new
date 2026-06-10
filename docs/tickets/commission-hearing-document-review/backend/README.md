# Backend — no work required

This feature is frontend-only. The meeting room's Documents tab reuses existing endpoints.

| Need                                  | Already provided by                                                                             | Location                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Application + submitted documents     | oRPC `enpCommissionApplication.get` (returns documents: requirementKey, fileObjectId, mimeType) | `enp-commission-applications.service.ts` (`shapeMany`) + `enp-commission-applications.schema.ts:32-37` |
| Link room → application               | `applicationId` on the hearing DTO                                                              | `commission-hearings.service.ts:521`, `commission-hearings.schema.ts:11`                               |
| View / download a file                | `GET /v1/files/{id}` (blob) or `?variant=signed` (1-hour presigned URL)                         | `files.controller.ts:128-149`, `files.service.ts:281-292`                                              |
| Access control (ENA + applicant only) | `getActiveRecordForUser` already authorizes the application's applicant and admins/ENA          | `files.service.ts:245-272`                                                                             |

No contract, schema, DB, controller, or service change in this feature.

> If a future requirement needs oppositors to see a redacted subset of documents, THAT would need a
> new gated endpoint (oppositors are currently not authorized for application files). Out of scope.
