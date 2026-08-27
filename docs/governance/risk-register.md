# Risk Register

**Owner:** GOV-1 · **Opened:** 2026-08-27 (M0) · **Review:** weekly (TOR Sec. 10.5) · **Resubmitted:** every milestone

TOR Sec. 10.5 requires a risk register maintained from M0 and reviewed weekly, and mandates that it track,
at minimum: the four backend enablement dependencies (Sec. 3.5); third-party SDK behaviour and accessibility
limitations, notably the KYC/liveness SDK; the pending signing-service determination (open item #24);
app-store review outcomes; device fragmentation on low-tier Android; and senior-user testing outcomes
requiring redesign. `pnpm gov:check` fails if any of those mandated entries is missing.

**Scoring.** Likelihood (L) and Impact (I) are 1–5; Exposure = L × I. Anything at Exposure ≥ 12 or touching a
wave gate is reviewed at the weekly meeting and reported in the weekly written report.

| Status | Meaning |
|---|---|
| `Open` | Live risk, mitigation in progress. |
| `Watch` | Mitigation in place; monitored for trigger conditions. |
| `Realised` | Occurred — managed as an issue, and as a Change Request where scope, schedule or cost moves. |
| `Closed` | No longer credible. |

---

## Register

| ID | Risk | Category | L | I | Exp | Status | Mitigation | Owner | Trigger / review |
|---|---|---|---|---|---|---|---|---|---|
| **R-01** | **Backend gap — bearer-token authentication.** Better Auth is configured cookie-only (`packages/auth/src/config.ts` has no bearer plugin); Swagger documents `cookieAuth` alone. AUTH-1 needs a documented `Authorization: Bearer` path. | Sec. 3.5 backend enablement | 4 | 5 | 20 | Open | AUTH-1 specifies the exact client-side interface required and submits it to the Client's backend team in week 1 (D-02 §6). **No insecure client-side substitute** is permitted (TOR Sec. 3.5): the app MUST NOT store raw credentials to replay sign-in. If the gap is unresolved by the AUTH-1 build window the slippage is reported here and at the milestone review — never absorbed silently. | Developer Tech Lead ↔ Client backend team | Weekly. Escalate if unresolved 2 weeks before AUTH-1 starts. |
| **R-02** | **Backend gap — mobile MFA.** `EmailVerifiedGuard` is a global Nest guard; for MFA-enabled users most `/api/v1/*` routes return `403 MFA required` until OTP verification, and there is no mobile MFA UI or native-client OTP contract. | Sec. 3.5 backend enablement | 4 | 4 | 16 | Open | AUTH-2 specifies the client-side contract against the existing `/api/v1/email/mfa/{status,request,verify,preference}` routes. Blocks the whole authenticated surface, not just AUTH-2, so it is treated as a Wave-1 coordination item even though AUTH-2 is Wave 2. | Developer Tech Lead ↔ Client backend team | Weekly. Escalate at M2 if the 403 path is still unhandled. |
| **R-03** | **Backend gap — push notification infrastructure.** No FCM/APNs endpoints, no device-token schema, no configuration. NOT-1 (Module G) has no server side, and NOT-1 must precede DEL-1. | Sec. 3.5 backend enablement | 4 | 4 | 16 | Open | NOT-1 specifies the device-registration and fan-out contract it needs and submits it in week 1. Sequencing risk is the real cost: NOT-1 gates DEL-1, so slippage moves two Wave-3 tickets. Reported as a schedule impact, not a scope deferral. | Developer PM ↔ Client backend team | Weekly. Escalate 3 weeks before Wave 3 opens. |
| **R-04** | **Backend gap — native (non-web) KYC SDK invocation.** Onboarding/KYC exists as a HyperVerge web flow; ONB-8/ONB-9 need native SDK invocation, licence and keys (INT-03). | Sec. 3.5 backend enablement | 4 | 5 | 20 | Open | ONB-8 specifies the native invocation and result-callback contract; Client supplies licence, keys and sandbox. A web-view fallback is **not** accepted as equivalent without written Client approval, because it changes the accessibility and senior-usability profile the SF-* criteria are tested against. | Developer Tech Lead ↔ Client | Weekly. **Gates M2** — escalate immediately on any slip. |
| **R-05** | **Signing-service determination pending (Annex E #24).** Whether intent (b) is a distinct e-signature service or a Module D wizard variant is undecided. FR-SGN-01 forbids assuming either. | Open item | 5 | 4 | 20 | Open | DSG-1's signing designs and SGN-1's build are both held. Escalated at M0 kick-off (`WN-002`) to protect DSG-1's one-to-two-sprint design lead. **Neither design nor build may start on an assumed answer.** If unresolved by M1, the Wave-2 plan is re-baselined by Change Request rather than by silently descoping SGN-1. | Client — Project Owner | Weekly. Needed by **M1**. |
| **R-06** | **Third-party SDK accessibility limits — KYC/liveness (FR-ON-09).** Vendor liveness UI is typically not fully controllable: screen-reader labelling, Reduce Motion, 200% font scale and the SF-10 target sizes may not be satisfiable inside the SDK's own screens. | Third-party SDK | 4 | 4 | 16 | Open | ONB-9 audits the SDK against SF-30..35 as its first task, not its last. Any limitation is raised in writing under DES-04 with a recommendation, and the SF-35 exception path is used only with written Client approval. QA-2 and QA-3 findings here are expected and budgeted for. | Developer QA Engineer (accessibility) | At ONB-9 start; re-reviewed at every QA-2 pass. |
| **R-07** | **App-store review outcome.** Rejection on privacy labelling, account deletion, permission justification or notarial-content policy would move M6. | Store / release | 3 | 4 | 12 | Open | REL-2 owns store readiness; the TOR requires a ≥ 10-working-day review buffer per platform for initial submission. Data-safety and privacy declarations are drafted at M2 (when identity data first flows), not at M6. ONB-6's Universal Links / App Links association files are set up in Wave 1 as a submission dependency. | Developer PM | At each store submission; buffer reviewed at M5. |
| **R-08** | **Device fragmentation on low-tier Android.** PERF targets (cold start ≤ 3.0 s, 60 fps, a stable 30-minute video session on 3 GB RAM) are hardest exactly where the senior-user cohort is most likely to be. Compounded by **open item #4** (device matrix) being unconfirmed and already past its M0 needed-by date. | Performance / device | 4 | 4 | 16 | Open | Escalate open item #4 at M0 kick-off (`WN-001`). QA-4 runs a pass at every wave gate rather than once at M5, so regressions surface while they are still cheap. Minimum target Android 8.0 / API 26 is fixed by decision record `TS-02` and enforced in `apps/mobile/android/app/build.gradle.kts`. | Developer Tech Lead | Weekly until #4 confirmed; then per QA-4 pass. |
| **R-09** | **Senior-user testing outcomes requiring redesign.** QA-3 needs ≥ 90% unassisted completion by testers aged 60+ and **blocks M6**. Findings at M5 that require layout or flow change are the most expensive possible time to learn them. | Senior-user testing | 4 | 5 | 20 | Open | Do not wait for QA-3: FND-1..FND-4 encode the SF-* rules as components and lint so conformance is measured continuously, and QA-2 runs a pass at every wave gate. A mandatory QA-3 re-test slot is already in the sequence (SF-40). Redesign arising from QA-3 is handled as a Change Request with schedule impact stated. | Developer PM / UI-UX Designer | At M5; mitigations reviewed from M2. |
| **R-10** | **Senior participant recruitment lead time.** QA-3 needs ≥ 8 unassisted participants aged 60+; recruitment is Client-owned (Sec. 10.1) and compensation policy is **open item #18**. | Schedule / dependency | 3 | 4 | 12 | Watch | Recruitment starts at M3, not M5. Needed-by for #18 pulled forward to M4 in practice so recruitment is not held by an unsettled policy. | Client — Project Owner | Monthly until M4, then weekly. |
| **R-11** | **Annex F ownership gaps in the RTM.** Generating the matrix from the TOR showed 26 numbered items with no owning ticket and 44 claimed by two or more tickets — Annex C forbids both. Unresolved, requirements silently go unbuilt or get built twice. | Governance / traceability | 5 | 3 | 15 | Open | Resolved provisionally in `rtm-ownership.json`; 34 rows are marked `Provisional` in the RTM and tabled as Annex F errata **CR-001** and **CR-002** at the M0 review. `pnpm gov:check` fails the build if any requirement loses its owner. | Developer PM | M0 review; closed on CR approval. |
| **R-12** | **Repository is a template, not the product.** `apps/mobile` is the Turbo Template client (todos feature, `/api/v1/example/todos` with no backend controller). Wave-1 tickets will be building on scaffolding that must be removed, and its remnants can be mistaken for product code. | Technical debt | 3 | 3 | 9 | Watch | D-02 §2 fixes the target structure. FND-1 and NAV-1 replace the template theme and navigation; the `todos` feature is removed by the ticket that first needs its route space. Dev-only endpoints are prohibited by `TS-05` regardless. | Developer Tech Lead | At FND-1 and NAV-1. |
| **R-13** | **Client review turnaround.** TOR Sec. 3.6.4 sets a 5-working-day review SLA and makes delays shift dependent milestones day-for-day. DSG-1 runs 1–2 sprints ahead precisely because design approval is on the critical path (DES-02). | Schedule / dependency | 3 | 4 | 12 | Watch | Submission queue and elapsed review days are reported in the weekly written report, so day-for-day shifts are evidenced as they accrue rather than argued at the milestone review. | Developer PM | Weekly. |

---

## Mandated-coverage check

TOR Sec. 10.5 names six things the register MUST track. Each is asserted by `pnpm gov:check`:

| TOR Sec. 10.5 mandated item | Register entry |
|---|---|
| Bearer tokens (Sec. 3.5) | R-01 |
| Mobile MFA (Sec. 3.5) | R-02 |
| Push infrastructure (Sec. 3.5) | R-03 |
| Native KYC SDK invocation (Sec. 3.5) | R-04 |
| Third-party SDK behaviour and accessibility limitations (KYC/liveness, FR-ON-09) | R-06 |
| Pending signing-service determination (open item #24) | R-05 |
| App-store review outcomes | R-07 |
| Device fragmentation on low-tier Android | R-08 |
| Senior-user testing outcomes requiring redesign | R-09 |
