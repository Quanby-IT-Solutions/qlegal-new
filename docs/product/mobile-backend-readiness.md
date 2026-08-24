# Mobile Backend Readiness

Assessment of whether the QLegal NestJS backend is ready for a production Flutter (or other native) mobile app.

**Verdict:** The API surface is largely ready. Auth and native transport are not mobile-first. You can prototype against the backend today; production mobile needs explicit work on bearer auth, MFA, realtime, uploads, video, and push.

| Layer | Estimate |
|-------|----------|
| REST / oRPC API | ~90% ready |
| Email/password auth (cookies) | ~60% ready |
| Native client transport | ~30% ready |

---

## What's already in good shape

### Contract-typed REST API

Business features live in `@repo/contracts` (`packages/contracts/src/modules/v1/`) and are served as versioned HTTP at `/api/v1/...`.

- URI versioning is set in `apps/backend/src/bootstrap.ts`
- Controllers implement oRPC contracts (e.g. `apps/backend/src/modules/v1/sessions/sessions.controller.ts`)
- Dev OpenAPI: `/api/v1/spec.json` and Scalar UI at `/api/v1/docs` (`apps/backend/src/config/swagger.config.ts`)
- Better Auth OpenAPI: `/api/v1/auth/open-api`

OpenAPI is skipped in production (`NODE_ENV === "production"`).

### Centralized session context

Every API request resolves Better Auth plus app role/tenancy through `SessionContextService`:

```ts
session = await getAuth().api.getSession({
  headers: fromNodeHeaders(req.headers),
})
```

See `apps/backend/src/common/session/session-context.service.ts`. Guards, oRPC, file uploads, and WebSockets all depend on this.

### Feature backends mobile will need

| Capability | Backend | Notes |
|------------|---------|--------|
| Email/password | Yes | `/api/v1/auth/sign-in/email`, `/sign-up/email`, `/get-session` |
| MFA OTP | Yes | `/api/v1/email/mfa/status\|request\|verify\|preference` |
| Profile | Yes | `GET /api/v1/profile/me` |
| Onboarding / KYC | Yes | Hyperverge start + progress; see `docs/product/quanby-legal-onboarding.md` |
| File uploads | Yes | `POST /api/v1/files/*` multipart |
| Socket.IO | Yes | Namespace `/events`, path `/socket.io` |
| LiveKit | Yes | `POST /v1/sessions/join-token` returns `{ token, livekitUrl, livekitRoomName }` |
| Maintenance kill-switch | Yes | `v1.maintenance.getStatus` |

### Flutter starter

`apps/mobile/` is a Turbo Template client, not a QLegal product app. It already:

- Calls Better Auth email/password
- Persists session cookies (`PersistCookieJar` + secure storage)
- Sets `Origin` to the backend origin so Better Auth CSRF checks pass

Key files:

- `apps/mobile/lib/services/api/api_client.dart`
- `apps/mobile/lib/features/auth/data/auth_repository.dart`
- `apps/mobile/lib/core/constants/api_constants.dart`

---

## Gaps and blockers

### 1. Auth is cookie-centric (P0)

Better Auth plugins are cookie cleanup + OpenAPI only — no bearer plugin:

```ts
plugins: [
  authCookieCleanupPlugin(),
  openAPI({ path: "/reference" }),
]
```

(`packages/auth/src/config.ts`)

Swagger documents `cookieAuth` (`better-auth.session_token`) only. Native clients must send cookies (and a trusted `Origin` on POSTs). Socket.IO handshakes use the same cookie session (`apps/backend/src/modules/v1/events/events.gateway.ts`).

There is no documented `Authorization: Bearer <token>` path.

### 2. MFA is enforced globally (P0)

`EmailVerifiedGuard` is a global Nest guard (`apps/backend/src/app.module.ts`). For MFA-enabled users, most `/api/v1/*` routes return `403 MFA required` until OTP is verified.

Allowed without completed MFA includes auth, health, email verification, MFA routes, and `GET /profile/me`.

The Flutter app has no MFA UI.

### 3. Google OAuth is web-only (P1)

`BETTER_AUTH_URL` defaults to the Next.js origin (`http://localhost:3001`). Native Google Sign-In needs a separate OAuth client and deep-link callback.

### 4. No push notification backend (P2)

No FCM/APNS endpoints, device-token schema, or env vars. `apps/mobile` only has local notifications (`awesome_notifications`).

### 5. Flutter app is a template (P0 for demo)

It targets `/api/v1/example/todos`, which is a contract without a backend controller (`v1.module.ts` has no `ExampleModule`). There is no LiveKit, Socket.IO, or multipart client.

### 6. Dev port mismatch

| File | Default |
|------|---------|
| `apps/backend/.env.example` | `PORT=3080` |
| `apps/mobile/.env.example` | `http://10.0.2.2:3000/api` |

Android emulator should use `http://10.0.2.2:3080/api` against local Nest.

### 7. CORS is browser-only

`configureCors` (`apps/backend/src/config/app.config.ts`) is an origin allowlist with credentials. Native HTTP clients ignore CORS. WebView, hybrid, and Socket.IO origin checks still need `CORS_ORIGINS` / `BETTER_AUTH_TRUSTED_ORIGINS` updated for any non-localhost origin.

---

## Readiness matrix

| Capability | Backend | Mobile client | Ready for production mobile? |
|------------|---------|---------------|------------------------------|
| REST / oRPC | Extensive | Template (todos only) | Partial |
| Email/password | Cookie sessions | Cookie jar + Origin hack | Partial |
| Bearer token | No | No | No |
| Google OAuth | Web redirect | No | No |
| MFA | Global guard | No UI | No |
| File upload | Yes | No | Backend only |
| WebSocket | Cookie handshake | No | Backend only |
| LiveKit | Token mint + lobby | No SDK | Backend only |
| Push | No | Local only | No |
| Onboarding / KYC | Hyperverge | No | Backend only |
| OpenAPI | Dev only | Not consumed | Partial |

---

## Auth flow today (mobile)

```
Flutter Dio
  → POST /api/v1/auth/sign-in/email
  → Set-Cookie (session_token)
  → CookieManager + manual Cookie header
  → Origin: <backend origin> (CSRF)
  → Backend getSession(fromNodeHeaders) → QlegalSessionContext
```

If the user has email MFA enabled, subsequent product APIs fail until `/api/v1/email/mfa/verify` succeeds.

---

## Environment

### Backend (required for auth + API)

From `apps/backend/.env.example` and `packages/auth/src/config.ts`:

| Variable | Mobile relevance |
|----------|------------------|
| `PORT` | Listen port (default **3080**) |
| `BETTER_AUTH_SECRET` | Server-side |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Must include whatever `Origin` the app sends |
| `BETTER_AUTH_URL` | OAuth redirect URIs (web-centric today) |
| `CORS_ORIGINS` | Web + WebSocket |
| `DATABASE_URL` | Server-side |

### When wiring product features

| Variable | Feature |
|----------|---------|
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Video sessions |
| `REDIS_URL` | Multi-instance Socket.IO |
| Hyperverge env vars | KYC / onboarding |
| **Missing:** `FCM_*`, `APNS_*` | Push |

### Mobile app today

`apps/mobile/.env.example`:

```
API_BASE_URL=http://10.0.2.2:3000/api
API_VERSION=v1
```

No split auth URL, LiveKit URL, or feature flags.

---

## Recommended path

### Prototype now

1. Point mobile `API_BASE_URL` at `http://10.0.2.2:3080/api` (emulator) or `http://<LAN-IP>:3080/api` (device).
2. Use email/password + existing cookie pattern.
3. Hit real endpoints (`GET /api/v1/profile/me`) instead of `/example/todos`.
4. Use `/api/v1/docs` in development for discovery.

### Before production (priority)

**P0**

1. Add Better Auth bearer-token support and document `Authorization: Bearer <session.token>` for native clients.
2. Implement MFA in mobile against `/api/v1/email/mfa/*`.
3. Retarget or remove the todos demo; align ports.

**P1**

4. Harden cookie vs bearer sending (Socket.IO handshake included).
5. Socket.IO client for messages, session events, maintenance banners.
6. LiveKit Flutter SDK + pre-join lobby (KYC, liveness, location) matching web.
7. Multipart file upload client.
8. Native Hyperverge SDK via `POST /api/v1/onboarding/hyperverge/start` (not the web SDK callback path).

**P2**

9. Push: device-token registration + FCM/APNS, tied to messages/appointments.
10. Mobile integration guide (auth, MFA, WebSocket, LiveKit, env matrix).
11. Native Google Sign-In (OAuth client + deep link).
12. Typed client from `/api/v1/spec.json` (dev) or a trimmed OpenAPI with bearer security.

---

## Related code

| Area | Path |
|------|------|
| Auth config | `packages/auth/src/config.ts` |
| Auth mount | `apps/backend/src/config/auth.config.ts` |
| Session context | `apps/backend/src/common/session/session-context.service.ts` |
| MFA / email-verified guard | `apps/backend/src/shared/guards/email-verified.guard.ts` |
| CORS | `apps/backend/src/config/app.config.ts` |
| OpenAPI | `apps/backend/src/config/swagger.config.ts` |
| v1 contracts | `packages/contracts/src/modules/v1/v1.contract.ts` |
| LiveKit tokens | `apps/backend/src/services/livekit/livekit-token.service.ts` |
| Events gateway | `apps/backend/src/modules/v1/events/events.gateway.ts` |
| Files | `apps/backend/src/modules/v1/files/files.controller.ts` |
| Flutter API client | `apps/mobile/lib/services/api/api_client.dart` |
| Onboarding (web + mobile intent) | `docs/product/quanby-legal-onboarding.md` |
| Transport / realtime security | `docs/security/phase-05-api-transport-realtime.md` |
