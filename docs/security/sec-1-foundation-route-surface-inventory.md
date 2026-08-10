# SEC-1 — Foundation verification and route-surface inventory

Date: 2026-08-10  
Method: static source inspection only; no application, test, or dependency-audit commands were run.  
Scope: `apps/backend` P0/P0.5. `apps/mobile` and the disabled `contract-copilot` module are excluded.

## Executive result

The foundation dependency is satisfied. The pinned `@thallesp/nestjs-better-auth` 2.2.0 adapter installs its `AuthGuard` as an `APP_GUARD` unless `disableGlobalAuthGuard` is set; this application only sets `disableControllers: true`. The pinned `@orpc/nest` 1.13.4 `@Implement` decorator applies Nest HTTP method metadata and `UseInterceptors(ImplementInterceptor)` to the controller method. Router expansion copies method metadata to generated methods. Consequently, Nest's normal request pipeline, including global, class-level, and method-level guards, executes before the oRPC interceptor. The admin and content-filter class guards are therefore effective under the pinned implementation.

One Low finding was identified: Scalar, generated specs, and Better Auth OpenAPI descriptions are exposed without an environment gate. No Critical or High SEC-1 finding was found.

## Scope and method

The review enumerated every active module imported by `apps/backend/src/modules/v1/v1.module.ts`, all active controller `@Implement` decorators, direct Nest HTTP method decorators, public/webhook controllers, common controllers, Better Auth middleware registration, and every `@SubscribeMessage` in the events gateway. Authentication and guard behavior were verified against installed pinned package source, not inferred from decorator names. Ownership and limiter adequacy are intentionally deferred to SEC-3 and SEC-4.

Inventory notation:

- **Anon** means `@AllowAnonymous()` is present at class or method level. All other Nest HTTP/oRPC entries are protected by the adapter's global Better Auth guard.
- Auth pattern **Q** means the handler resolves `context.qlegal` and/or `req.qlegalSessionContext`; **S** means Better Auth `@Session()`/`req.session`; **G** means explicit Qlegal/role/tenancy guards; **BA** means the Better Auth handler or global guard; **WS** means handshake session plus socket membership checks.
- **Risk** is the Area-2 trace trigger. `Yes` means SEC-3 must trace the handler to its ownership/role predicate. `No` is limited to health, static/reference, or self-only surfaces with no sensitive resource identifier or mutation. Mixed rows name their exceptions.

## Foundation verification

### Better Auth global guard

`apps/backend/src/app.module.ts:47` calls `AuthModule.forRoot({ auth: getAuth(), disableControllers: true })`. In installed adapter 2.2.0, `disableGlobalAuthGuard` defaults to `false`; `forRoot` independently removes controllers when `disableControllers` is true and adds `{ provide: APP_GUARD, useClass: AuthGuard }` when `disableGlobalAuthGuard` is false. `AllowAnonymous` writes `PUBLIC` metadata, which that guard reads. Therefore authentication is default-on for Nest controller routes and explicit anonymous decorators opt out. The Express Better Auth middleware is outside the Nest guard pipeline and authenticates/authorizes its own operations.

### `@orpc/nest` guard execution

Definitive static conclusion: **guards execute**. Installed `@orpc/nest` 1.13.4 `Implement()` applies the corresponding Nest `Get`/`Post`/`Put`/`Patch`/`Delete` decorator plus `UseInterceptors(ImplementInterceptor)`. For router-valued implementations it copies all method and constructor method metadata before decorating generated methods. These are ordinary Nest routes, so global `APP_GUARD`s and `@UseGuards` metadata are evaluated before interceptors. This validates the class-level `QlegalSessionGuard`/`RoleGuard` and `@Roles` protection in `admin.controller.ts:15-16` and `content-filter-admin.controller.ts:12-13`. Runtime verification remains a useful regression test, but release assurance does not depend on an unresolved framework question.

### Qlegal session hydration

`SessionModule.configure()` applies `SessionContextMiddleware` to all routes (`session.module.ts:12-15`). The middleware awaits `resolveForRequest()` before calling `next()` for `/api/*`, excluding `/auth/` (`session-context.middleware.ts:13-24`). The service obtains the Better Auth session, rejects missing/deleted users, loads platform role/profile/sub-org ownership, stores the result both in a request `WeakMap` and `req.qlegalSessionContext`, and returns a least-privileged role with an empty tenant set if profile lookup fails (`session-context.service.ts:22-119`). The oRPC context factory independently awaits the same cached resolver and publishes the result as `context.qlegal` (`orpc.module.ts:17-34`).

The documented absent-hydration race is not present on active `/api/*` Nest/oRPC routes: middleware does not call `next()` until resolution completes, and the oRPC factory also awaits it. Hydration is intentionally absent for Better Auth middleware, docs/spec routes, and non-API routes. A resolver or database error returns `null`; authentication may still be valid, but Qlegal guards/manual resolvers fail closed or produce role `none`. SEC-3 must verify each manual resolver handles `null` before service access.

### Filters, CORS, and documentation

- `HttpExceptionFilter` catches `HttpException`, normalizes the response, and does not return stack traces (`http-exception.filter.ts:4-73`). Non-HTTP errors fall through to Nest's default 500 handler.
- `MulterExceptionFilter` maps oversize uploads to 413 and other Multer failures to 400 without returning a stack (`multer-exception.filter.ts:10-56`).
- CORS uses the trimmed `CORS_ORIGINS` allowlist with credentials and exposes only the document-password header (`app.config.ts:35-43`); WebSocket CORS uses the same allowlist (`events.gateway.ts:74-90`). No wildcard was found.
- Swagger/Scalar and generated specs are always registered at bootstrap (`bootstrap.ts:259`; `swagger.config.ts:46-72`). Better Auth OpenAPI endpoints are also always registered (`auth.config.ts:41-68`). See QL-TRANSPORT-001, which SEC-7 expands to include the metrics surface.

## Canonical route-surface inventory

### 1. Active oRPC surface (320 procedures)

Every procedure below is an `@Implement(...)` Nest route. Unless an exception is stated, anonymous = No and Area-2 risk = Yes. The source controller is the module-named `*.controller.ts` file.

| Module | Count | Procedures | Auth pattern | Anonymous / Area-2 risk |
| --- | ---: | --- | --- | --- |
| admin | 35 | `dashboard`, `listUsers`, `listTickets`, `getTicket`, `updateTicketStatus`, `updateUserRole`, `setComplianceAccess`, `identityAudits`, `reviewIdentity`, `scSyncStatus`, `grantExamRetake`, `softDeleteUser`, `restoreUser`, `listUserAudits`, `revokeCertificate`, `reinstateCertificate`, `setEnpScCommissionStatus`, `syncEnpScCommissionFromSc`, `listPayments`, `listTokenTransactions`, `markPaymentPaid`, `listRefundRequests`, `approveRefundRequest`, `rejectRefundRequest`, `refundPayment`, `listSubOrgs`, `doconchainParentOrg`, `listDoconchainSubOrgs`, `listDoconchainSubOrgTypes`, `createDoconchainSubOrg`, `createSubOrg`, `updateSubOrg`, `softDeleteSubOrg`, `registryOversight`, `cancellationAnalytics` | G/Q | No / Yes, all |
| appointments | 42 | `searchDirectory`, `resolveBookingInvite`, `rotateBookingInvite`, `list`, `listPendingPrincipalIenQuicksign`, `listAllMeetingRecordings`, `get`, `listAttachments`, `listBookedDocumentTypes`, `getDocumentTypeOverview`, `listMeetingRecordings`, `linkMeetingDocument`, `createMeetingDocumentProject`, `updateMeetingDocumentFee`, `deleteMeetingDocument`, `linkMeetingRecording`, `deleteMeetingRecording`, `getMeetingPaymentStatus`, `listMeetingPaymentBrands`, `createMeetingPayment`, `simulateMeetingPayment`, `create`, `updateStatus`, `sendBookingQuote`, `acceptBookingQuote`, `getBookingQuotePaymentStatus`, `getBookingQuotePaymentBrands`, `createBookingQuotePayment`, `visaSrcIdentityLookup`, `visaSrcInitiateValidation`, `visaSrcCompleteValidation`, `visaSrcPrepareProfile`, `visaSrcEnrollCard`, `visaSrcCheckout`, `completeVisaSrcPayment`, `declineBookingQuote`, `cancelAppointment`, `applyClientNoShow`, `getClientCancelPreview`, `recordIenAttestation`, `listIenAttestations`, `resolveIenSignUrl` | Q/S | `searchDirectory`, `resolveBookingInvite` anonymous; Yes except static brand/directory results require handler-level review |
| auth-profile | 12 | `me`, `ensureClientProfile`, `bootstrapRole`, `cancelEnpOnboarding`, `update`, `identityHistory`, `dismissIdentityExpiryNotice`, `dismissCommissionExpiryWarning`, `snoozeCommissionExpiryWarning`, `dismissGovernmentIdExpiryWarning`, `snoozeGovernmentIdExpiryWarning`, `acceptTerms` | S/Q | No / Yes; `me` is handler-level self-only |
| cert-exam | 7 | `listExams`, `getAttempts`, `startExam`, `submitSection`, `resumeExam`, `submitExam`, `devPerfectExam` | S | No / Yes except `listExams` handler-level |
| commission-hearings | 20 | `get`, `listMine`, `listForAdmin`, `openSession`, `endSession`, `issueJoinToken`, `inviteApplicant`, `lobbyCheck`, `recordingStarted`, `recordingStopped`, `getPaymentStatus`, `createPayment`, `simulatePayment`, `listChat`, `sendChat`, `fileOpposition`, `listOppositions`, `forwardOpposition`, `grantOppositorAccess`, `decideOpposition` | Q | No / Yes, all |
| compliance-audit | 11 | `listCommissionRecords`, `listEnbs`, `inspectEnb`, `requestEnbCopy`, `listNotarizedDocuments`, `getNotarizedDocument`, `listAvRecordings`, `getAvRecordingUrl`, `createExport`, `listMyAccessLog`, `verifyChain` | G/Q | No / Yes, all |
| content-filter | 5 | `list`, `create`, `update`, `setActive`, `delete` | G | No / Yes, all (admin state) |
| contract-ai | 4 | `generate`, `analyze`, `chat`, `agenticSummarize` | S/Q | No / Yes, all (document/cost) |
| document-review-requests | 13 | `list`, `get`, `create`, `approve`, `advanceQuicksign`, `prepareQuicksignSigning`, `sendQuote`, `acceptQuote`, `ensureQuoteAppointment`, `declineQuote`, `reject`, `cancel`, `claim` | Q | No / Yes, all |
| email-mfa | 5 | `status`, `requestOtp`, `verifyOtp`, `getPreference`, `setPreference` | S | No / Yes for mutation; status/preference reads handler-level |
| email-verification | 3 | `status`, `requestOtp`, `verifyOtp` | S | No / Yes for mutation; status handler-level |
| enb-access | 9 | `lookupEntry`, `submitVirtualRequest`, `listMyRequests`, `viewGrantedEntry`, `viewGrantedEnb`, `getPaymentStatus`, `listPaymentBrands`, `createPayment`, `simulatePayment` | Q | No / Yes except payment brands handler-level |
| enp-commission-applications | 8 | `submit`, `listMine`, `listForReview`, `get`, `scheduleSummaryHearing`, `grant`, `deny`, `getCommission` | Q/G | No / Yes, all |
| enp-document-types | 5 | `listForEnp`, `listMine`, `create`, `update`, `delete` | S/Q | `listForEnp` anonymous; Yes for mine/mutations, public list handler-level |
| examples | 5 | `todo.list`, `todo.get`, `todo.create`, `todo.update`, `todo.delete` | S | list/get anonymous; ID inputs and mutations Yes; list handler-level |
| integration | 6 | `startTraining`, `syncAccount`, `progress`, `certificate`, `simulateCompletion`, `syncCourseCompletion` | S | No / Yes for state/certificate; progress handler-level |
| legal-templates | 13 | `listForms`, `createCustomForm`, `registerUpload`, `deleteUpload`, `getUploadAccess`, `validateUpload`, `listFields`, `upsertFields`, `getFormDraft`, `getFormPreview`, `upsertFormDraft`, `getDraft`, `upsertDraft` | S/Q | No / Yes except static form listing handler-level |
| livekit-usage | 3 | `listForEnp`, `getAppointmentDetail`, `listForAdmin` | Q/G | No / Yes, all |
| maintenance | 7 | `listForAdmin`, `createForAdmin`, `cancelForAdmin`, `completeForAdmin`, `listForUser`, `getStatus`, `setMode` | G/S | `listForUser`, `getStatus` anonymous; admin/state routes Yes; public status handler-level |
| messages | 9 | `listConversations`, `getMessages`, `send`, `getFilterTerms`, `openConversation`, `resolvePeerByEmail`, `searchPeers`, `getPeerProfile`, `markRead` | S | No / Yes except filter terms handler-level |
| onboarding | 7 | `progress`, `submitStep`, `startHypervergeAttempt`, `syncHypervergeSdkCallback`, `skipEnpKyc`, `completeCertificationCourse`, `startQLearnCourse` | S/Q | No / Yes, all |
| payments | 3 | `list`, `get`, `create` | S | No / Yes, all |
| quicksign | 15 | `list`, `listInPersonSessions`, `get`, `create`, `addSigner`, `setWitnesses`, `setSigningMode`, `retryDcProject`, `applyPresignedSeal`, `recordIenAttestation`, `listIenAttestations`, `initiateSigningProject`, `generatePlotLink`, `markPlotComplete`, `finalize` | Q | No / Yes, all |
| registry | 14 | `list`, `stats`, `listEnbAccessRequests`, `get`, `create`, `finalizeSessionDraft`, `bulkScSync`, `refreshNotarizedDocument`, `recordIncompleteAct`, `createEnbAccessRequest`, `decideEnbAccessRequest`, `getProtestProceedings`, `upsertProtestProceedings`, `submitMonthlyNotarialBook` | S/Q/G | No / Yes, all |
| sessions | 32 | `list`, `get`, `updateStatus`, `lobbyCheck`, `startHostedLiveness`, `getSessionLivenessStatus`, `completeSessionLiveness`, `issueJoinToken`, `issueGuestJoinToken`, `enableGuestSigner`, `inviteSessionGuest`, `listSessionChat`, `sendSessionChat`, `startRecording`, `listMeetingSignerParticipants`, `listMeetingDocumentSignerAssignments`, `setMeetingDocumentSigners`, `listMeetingDocumentSigners`, `initiateMeetingSigning`, `generateMeetingDocumentSignLink`, `generateMeetingDocumentPlotLink`, `markMeetingDocumentPlotComplete`, `markSignedForCurrentUser`, `getMeetingEnbSigningStatus`, `startMeetingEnbSigning`, `listMeetingEnbSignatureRequests`, `signMeetingEnbEntry`, `locationVerification.verifyLocation`, `locationVerification.checkVpn`, `locationVerification.getLobbyStatus`, `presence.capturePresence`, `presence.getPresenceStatus` | S/Q | No / Yes, all (session/video/location/chat data or resource ID) |
| signed | 6 | `listDocuments`, `requestCertifiedTrueCopy`, `getCtcPaymentStatus`, `listCtcPaymentBrands`, `createCtcPayment`, `simulateCtcPayment` | Q | No / Yes except payment brands handler-level |
| sub-orgs | 4 | `list`, `get`, `create`, `members` | S/Q | No / Yes, all |
| tickets | 3 | `list`, `get`, `submit` | S | submit anonymous; all Yes because ticket data/mutation |
| tokens | 6 | `get`, `listLedger`, `listPaymentBrands`, `purchase`, `getPurchaseStatus`, `getSessionChargePreview` | Q | No / Yes except payment brands handler-level |
| wallet | 8 | `get`, `listLedger`, `getEnpEarnings`, `listEnpEarningsLedger`, `applyToQuote`, `removeFromQuote`, `requestRefund`, `createCancellationFeePayment` | Q | No / Yes, all |

The disabled `contract-copilot` controller contains five decorators but its module import is commented out in `v1.module.ts:11-12,61-63`; it is not counted as a reachable route.

### 2–4. Direct Nest HTTP, webhook, and common-controller surfaces (42 active routes)

| Surface/module | Routes | Auth pattern | Anonymous / Area-2 risk |
| --- | --- | --- | --- |
| common/bootstrap | `POST /api/v1/dev/sync-admin-role`, `POST /api/v1/dev/sync-super-admin-role` | BA/Q | No / Yes (role grant) |
| common/metrics | `GET /api/v1/metrics` | BA | Yes / No (operational metric; SEC-6 should assess exposure) |
| health | `GET /api/v1/health/live`, `/ready`, `/health` | BA | Yes / No |
| email verification | `GET /api/v1/email-verification/status`, `POST .../request`, `POST .../verify` | BA/S | No / mutations Yes, status handler-level |
| email MFA | `POST /api/v1/email-mfa/admin-session/verify` | BA/S | No / Yes |
| compliance audit | `GET /api/v1/compliance/documents/:actId/notarized-pdf`, `.../integrated-notarized-bundle`; `GET /api/v1/compliance/recordings/:id/stream` | G/Q | No / Yes |
| files | `POST /api/v1/files`, `/for-notary`, `/for-open-upload`, `/commission-opposition`, `/dm-attachment`, `/legal-template-upload`; `GET /api/v1/files/:id`; `DELETE /api/v1/files/:id` | G/Q | No / Yes |
| appointments | `POST /api/v1/appointments/:id/meeting-documents/principal-upload`, `POST .../:id/meeting-recordings/upload` | G/Q | No / Yes |
| verify | `POST /api/v1/verify/document`, `POST .../upload`, `GET .../certificate/:accessKey`; `GET /api/v1/verify/enp-commission` | BA | Yes / Yes where key/upload supplied; ENP commission list handler-level |
| internal AI | `POST /api/v1/internal/ai/resolve-download` | G | No / Yes (document/external dereference) |
| onboarding webhook | `POST /api/v1/onboarding/hyperverge/webhook` | provider signature | Yes / Yes |
| LiveKit webhook | `POST /api/v1/livekit/webhook` | provider signature | Yes / Yes |
| payment webhooks | `POST /api/v1/payments/tlpe/webhook`, `/hitpay/webhook`, `/gateway/webhook` | provider signature | Yes / Yes |
| sessions | `GET /api/v1/sessions/meetings/:meetingId/documents/:documentId/notarized-pdf`, `.../integrated-notarized-bundle` | G/Q | No / Yes |
| legal templates | `POST /api/v1/legal-templates/forms/:formId/render` | BA/S | No / Yes |
| registry | `GET /api/v1/registry/acts/:actId/notarized-pdf`, `.../integrated-notarized-bundle` | G/Q | No / Yes |
| integration | `GET /api/v1/integration/lms/training/certificate/download`, `GET .../admin/:userId/download` | G/Q | No / Yes |
| quicksign | `GET /api/v1/quicksign/:projectId/notarized-pdf`, `.../integrated-notarized-bundle` | G/Q | No / Yes |

The disabled `POST /api/v1/contract-copilot/create-stream` is excluded with its module.

### 5. Better Auth middleware surface

| Route family | Registration | Auth | Area-2 risk |
| --- | --- | --- | --- |
| `/api/v1/auth/*` | URL is rewritten to Better Auth's `/auth/*` and handled by `toNodeHandler(getAuth())` (`auth.config.ts:18-38,55-68`) | Better Auth endpoint-specific policy; Nest guards do not apply | Yes for account/session/OAuth mutations; SEC-2 owns endpoint-level review |
| `GET /api/v1/auth/open-api` | Direct Express registration (`auth.config.ts:41-47,63-66`) | Anonymous | No; disclosure finding QL-TRANSPORT-001 |

The route family includes the pinned Better Auth email/password, session, account and configured social-provider endpoints. SEC-2 must derive the exact endpoint list from the pinned Better Auth schema because it is runtime-generated rather than declared as Nest decorators.

### 6. WebSocket surface (7 inbound events)

Namespace `/events`, Socket.IO path `/socket.io`; handshake authentication resolves a Better Auth cookie session and disconnects clients without a user (`events.gateway.ts:85-130`).

| Event | Auth/ownership pattern | Area-2 risk |
| --- | --- | --- |
| `ping` | authenticated handshake | No |
| `join-session` | WS + validates UUID + database session-room membership | Yes |
| `leave-session` | WS + validates UUID; leaving is local to the socket | No |
| `session:recording-notice` | WS + validates payload + participant lookup before broadcast | Yes |
| `join-dm` | WS + validates ID + database conversation membership | Yes |
| `leave-dm` | WS + validates ID; leaving is local to the socket | No |
| `dm:typing` | WS + validates payload + database conversation membership | Yes |

## Active-module accounting

All 34 active imports in `v1.module.ts` are represented: admin; appointments; auth-profile; cert-exam; commission-hearings; compliance-audit; content-filter; contract-ai; document-review-requests; email-mfa; email-verification; enb-access; enp-commission-applications; enp-document-types; events; examples; files; health; integration; legal-templates; livekit-usage; maintenance; messages; onboarding; payments; quicksign; registry; sessions; signed; sub-orgs; tickets; tokens; verify; wallet. Modules without oRPC procedures appear in the direct HTTP or WebSocket tables. Contract Copilot is explicitly disabled and excluded.

## SEC-1 findings

| ID | Severity | Area | Evidence | Issue | Recommended fix |
| --- | --- | --- | --- | --- | --- |
| QL-TRANSPORT-001 | Medium | API and transport | `apps/backend/src/bootstrap.ts:259`; `apps/backend/src/config/swagger.config.ts:46-72`; `apps/backend/src/config/auth.config.ts:41-47,63-66` | Scalar UI, generated API specs, and Better Auth OpenAPI output are registered without an environment or explicit access gate. This exposes a precise route/schema inventory in production and bypasses the Nest authentication guard because these routes are registered directly on the adapter. SEC-7 expands this finding to include the unauthenticated metrics surface. | Gate all documentation registrations behind an explicit `ENABLE_API_DOCS` setting that defaults false in production, or protect them at the edge. Restrict metrics to the monitoring identity/network. Do not rely on obscurity as endpoint authorization. |

## Positive assurance

The review inspected `app.module.ts`, `bootstrap.ts`, `v1.module.ts`, the session module/middleware/service/interceptor, oRPC context module, auth/app/Swagger configuration, both exception filters, all active `modules/v1` controllers, the events gateway, common bootstrap/metrics controllers, route contracts, the lockfile, and installed source for `@thallesp/nestjs-better-auth` 2.2.0 and `@orpc/nest` 1.13.4. Authentication is default-on for Nest routes; `@AllowAnonymous` is an explicit opt-out; oRPC routes retain Nest guard semantics; session hydration is awaited and request-cached; HTTP and WebSocket CORS use configured allowlists; the reviewed filters do not expose stacks; every active V1 module is accounted for across the six required surfaces.

## Inputs for SEC-3 and SEC-4

### SEC-3 authorization/IDOR

- Trace every row marked Area-2 risk = Yes from controller/gateway through service to the Drizzle/external dereference predicate.
- Treat `admin`, `content-filter`, compliance, file, internal-AI, and admin LMS routes as guard-dependent positive starting points, while still verifying service scoping.
- Diff and normalize the manual Q auth-resolution variants. In particular, prove every handler rejects `null`/role `none` before service access.
- Verify anonymous invite/access-key routes bind the supplied token to one permitted resource and do not broaden lookup scope.
- Preserve the WebSocket membership checks and trace their database predicates; leave/ping need only handler-level review.

### SEC-4 rate limiting/abuse

- Use 320 active oRPC procedures, 42 active direct HTTP routes (including five webhook routes and two common-controller routes), the Better Auth route family plus its OpenAPI route, and seven WebSocket events as the denominator.
- Treat OTP, sign-in/sign-up/recovery, public ticket submission, public verification/upload, booking invite resolution, payment creation/webhooks, AI/document generation, external-provider calls, file uploads, join-token issuance, chat/typing/presence, and all WebSocket events as abuse/cost candidates.
- Documentation/spec routes need a simple global limit if left enabled. WebSocket connection attempts and `ping`/leave events still need flood controls even where Area-2 risk is No.
- Keep webhook authenticity separate from rate limiting: anonymous means provider-authenticated, not trusted by network location.
