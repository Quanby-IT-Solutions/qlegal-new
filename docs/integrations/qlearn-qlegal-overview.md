# QLearn in QLegal — short overview

QLegal connects **ENP onboarding** to **QLearn** so learners can open the certification course in QLearn, finish it there, and QLegal can read progress and mark onboarding complete when appropriate.

**More detail on SSO (HMAC vs one-time code):** [lms-sso-handshake-spec.md](./lms-sso-handshake-spec.md)

---

## QLearn HTTP APIs (called by QLegal)

All paths are under `{LMS_INTEGRATION_BASE_URL}` (e.g. `https://qlearn.example.com/api/v1`). Every call is **POST** with JSON, plus optional `Authorization: Bearer <LMS_INTEGRATION_API_KEY>`.

| QLearn route | Purpose (ENP draft) |
|--------------|----------------------|
| `/integration/users/upsert` | §1 — create/update learner mirror of QLegal user |
| `/integration/course-enrollments` | §2 — enroll user in class (and optional course) |
| `/integration/sso/create-code` | §3 — one-time SSO code + redirect (**only if** handoff mode is `create_code`) |
| `/integration/progress/query` | §4 — learner progress / completion |
| `/integration/certificates/query` | §5 — certificate metadata for learner |

The client also implements **`POST /integration/certificates/validate`** for public verify flows; nothing in QLegal calls it yet.

**SSO handoff (browser):**

- **`create_code` (default):** QLegal uses §3 response (or builds a redeem URL with `code`/`class`) and sends the user to QLearn’s login/redeem URL (`LMS_INTEGRATION_SSO_REDEEM_URL`).
- **`hmac`:** QLegal **does not** call `/integration/sso/create-code`. It redirects to `LMS_INTEGRATION_COURSE_URL` with `email`, `exp`, `sig`, `class` (see SSO spec). QLearn must verify the shared secret (`QLEGAL_SSO_SHARED_SECRET` on QLearn = `LMS_INTEGRATION_SHARED_SECRET` on QLegal).

---

## Where the code lives

| Layer | Files |
|--------|--------|
| **HTTP client → QLearn** | `apps/backend/src/services/lms/lms.client.ts` |
| **Map DB user → upsert payload** | `apps/backend/src/services/lms/build-lms-upsert-input.ts` |
| **Nest wiring** | `apps/backend/src/services/lms/lms.module.ts`; `apps/backend/src/app.module.ts` imports `LmsModule` |
| **Quiet sync after profile updates** | `apps/backend/src/services/lms/lms-sync.service.ts`, invoked from `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts` |
| **Integration orchestration** (start training, sync account, progress, certificate, completion) | `apps/backend/src/modules/v1/integration/integration.service.ts` + `integration.controller.ts` + `integration.module.ts` |
| **Onboarding “start QLearn”** | `apps/backend/src/modules/v1/onboarding/onboarding.service.ts` (`startQLearnCourse`) + `onboarding.controller.ts` |
| **Contracts (paths + schemas)** | `packages/contracts/src/modules/v1/integration/*`, `packages/contracts/src/modules/v1/onboarding/onboarding.contract.ts` |
| **Web: hooks + UI toggle** | `apps/web/features/onboarding/api/lms-training.hooks.ts`, `apps/web/features/onboarding/components/certification-course-step.tsx` |
| **Web: post-SSO landing** | `apps/web/app/(auth)/sso/callback/page.tsx` |
| **Env validation** | `apps/backend/src/config/env.config.ts`, `apps/web/env.ts` |

**QLearn-facing oRPC routes (authenticated, backed by integration service):**

- `POST /integration/lms/training/start`
- `POST /integration/lms/sync-account`
- `GET /integration/lms/training/progress`
- `GET /integration/lms/training/certificate`
- `POST /integration/lms/training/sync-completion`
- Dev only: `POST /integration/lms/training/_dev/simulate-completion`

**Onboarding-specific:**

- `POST /onboarding/enp/qlearn/start` — ENP onboarding step that returns the redirect URL for the browser.

---

## Environment variables

### Backend (`apps/backend` — validated in `env.config.ts`)

| Variable | Role |
|----------|------|
| `LMS_INTEGRATION_BASE_URL` | QLearn API base (`…/api/v1`). Omit for **stub mode** (no real HTTP). |
| `LMS_INTEGRATION_API_KEY` | Optional Bearer token for QLearn. |
| `LMS_INTEGRATION_SSO_HANDOFF_MODE` | `create_code` \| `hmac` (default `create_code`). |
| `LMS_INTEGRATION_SHARED_SECRET` | HMAC SSO; **must match** QLearn `QLEGAL_SSO_SHARED_SECRET` when using `hmac` (and for signed stub redirects). |
| `LMS_INTEGRATION_COURSE_URL` | Where the browser lands for the course (or HMAC entry). Required for `hmac` with a live base URL. |
| `LMS_INTEGRATION_SSO_REDIRECT_URI` | §3 `redirectUri` back to QLegal after redeem. If unset: `{publicAppUrl}/sso/callback` (see `publicAppUrl()` in backend `env.config`). |
| `LMS_INTEGRATION_SSO_REDEEM_URL` | QLearn page that redeems SSO `code` (default in code targets `…/sso/login`). |
| `LMS_INTEGRATION_DEFAULT_CLASS_CODE` | Enrollment class identifier. |
| `LMS_INTEGRATION_DEFAULT_COURSE_ID` | Optional course id passed to enroll. |
| `LMS_INTEGRATION_DEMO_EMAIL` / `LMS_INTEGRATION_DEMO_PASSWORD` | Optional; returned with responses for demos when set. |

### Web (`apps/web` — `env.ts`)

| Variable | Role |
|----------|------|
| `NEXT_PUBLIC_ENABLE_LMS_INTEGRATION` | `"true"` shows the **QLearn certification** path instead of the in-app read-through course UI. |

`apps/web/.env.example` also lists several `LMS_INTEGRATION_*` copies for reference; live server calls still use **backend** env vars.

---

## What we need from QLearn

1. **Stable base URL + API prefix** (`/api/v1` as agreed).
2. **Integration key** if routes are gated (Bearer token QLegal sends).
3. **Implemented endpoints** §1–§5 above, with predictable JSON shapes (QLegal tolerates common camelCase/snake_case variants).
4. **Chosen SSO path:**
   - **§3 codes:** redeem URL + honoring `redirectUri` after login; **or**
   - **HMAC landing:** middleware on the course/sso route Verifying `sig` over `email:exp`, short TTL, issuing a session — per [lms-sso-handshake-spec.md](./lms-sso-handshake-spec.md).
5. **Real `classCode` (and course id if required)** for the ENP program so enrollments match production cohorts.
6. **Accurate progress** on §4 so QLegal can run `sync-completion` and advance onboarding when the learner has passed/completed.
