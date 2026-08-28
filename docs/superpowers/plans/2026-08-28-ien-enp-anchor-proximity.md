# IEN ENP Anchor Proximity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Block IEN in-person notarization signing unless each client/witness is within 50 metres of the ENP's verified anchor location captured before signing links are sent.

**Architecture:** Reuse the existing lobby location verification pipeline for GPS, VPN, PH-country, accuracy, and audit checks. Add a durable ENP anchor capture per appointment and compare client/witness signing-time captures against that anchor using the existing server-side Haversine helper. The final enforcement remains backend-side in `resolveSignUrl`, so users cannot bypass the UI.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind/shadcn, TanStack Query + oRPC, NestJS, Drizzle ORM/PostgreSQL, Zod contracts.

**Spec:** User request in chat: before initiating signing, the ENP captures the location that client proximity is based on; clients are blocked if they are not within 50m from the ENP during IEN notarization; avoid Google Maps for the proximity check if possible; inspect current location verification and reuse it.

## Global Constraints

- Use `pnpm`, never npm/yarn.
- Keep `apps/web/app/**/page.tsx` routing-only; put business logic under `features/`.
- Use oRPC contract-first: schemas and routes in `packages/contracts`, controller/service in `apps/backend`, hooks in `apps/web`.
- Use Drizzle schema in `packages/db/src/schema.ts`; generate migration with `pnpm db:generate`.
- Do not create app barrel files.
- Co-locate app-local types with implementation.
- Proximity distance is `50` metres by default.
- Do not add Google Maps for proximity. Existing lobby verification may still use Google/OSM for country/address, but the 50m comparison must use raw GPS coordinates and Haversine math.
- Location values are sensitive. Never show raw latitude/longitude in normal user UI; keep exact coordinates server-side/audit-only.
- Backend enforcement is mandatory. UI gating is only a convenience.

---

## Current System Findings

- Existing location verification lives in `apps/backend/src/modules/v1/sessions/location-verification.service.ts` and `apps/web/features/sessions/components/lobby-location-blocker.tsx`.
- The lobby flow already captures browser GPS, checks GPS accuracy, checks VPN/proxy, reverse-geocodes country, and writes `session_location_verify` audit rows.
- Reverse geocoding currently prefers Google Maps through `apps/backend/src/modules/v1/sessions/lib/google-maps-geocode.ts`, with OpenStreetMap Nominatim fallback in `apps/backend/src/modules/v1/sessions/lib/osm-nominatim-geocode.ts`.
- Existing distance math is already available as `calculateDistanceKm()` in `apps/backend/src/modules/v1/sessions/lib/location-verification.ts`.
- Existing IEN presence gate data is stored in `session_presence_captures` in `packages/db/src/schema.ts`.
- Existing signing defense is in `apps/backend/src/modules/v1/ien-attestation/ien-attestation.service.ts` inside `resolveSignUrl()`, which already checks `isPresenceGateOpenForUser()` for in-person QuickSign.
- Existing in-person IEN signing UI is `apps/web/features/appointments/components/ien-presence-gate.tsx` and route entry is `apps/web/features/appointments/components/ien-sign-route-entry.tsx`.
- Existing QuickSign initiation/finalization UI paths include `apps/web/features/quicksign/components/step-plot-fields.tsx` and `apps/web/features/quicksign/components/ien-review-document-card.tsx`.

## File Structure

- Modify `apps/backend/src/config/env.config.ts`: change/add proximity env default to 50m and add anchor TTL if needed.
- Modify `packages/db/src/schema.ts`: add ENP anchor fields to `session_presence_captures` or create `session_presence_anchors`.
- Create migration under `packages/db/src/migrations/<generated>/migration.sql`.
- Modify `packages/contracts/src/modules/v1/sessions/session-presence.schema.ts`: add anchor capture/status schemas.
- Modify `packages/contracts/src/modules/v1/sessions/session-presence.contract.ts`: add anchor routes.
- Modify `apps/backend/src/modules/v1/sessions/session-presence.service.ts`: add anchor capture, anchor status, anchor-based client evaluation, audit payloads.
- Modify `apps/backend/src/modules/v1/sessions/session-presence.controller.ts`: expose new oRPC handlers.
- Modify `apps/backend/src/modules/v1/ien-attestation/ien-attestation.service.ts`: enforce anchor-based proximity in `resolveSignUrl()`.
- Modify `apps/web/features/appointments/api/session-presence.hooks.ts`: add anchor hooks.
- Create `apps/web/features/quicksign/components/enp-location-anchor-card.tsx`: ENP captures anchor before initiation/finalization.
- Modify `apps/web/features/quicksign/components/step-plot-fields.tsx`: require anchor before `initiateSigningProject` for in-person live IEN.
- Modify `apps/web/features/quicksign/components/ien-review-document-card.tsx`: require anchor before sending signing links/finalizing.
- Modify `apps/web/features/appointments/components/ien-presence-gate.tsx`: show anchor-based distance/waiting messages for clients/witnesses.
- Modify relevant tests next to changed files.

## Data Model Decision

Prefer creating a separate `session_presence_anchors` table instead of overloading `session_presence_captures`.

Reasons:
- The anchor is one ENP baseline per appointment, not a per-user signing attempt.
- Clients/witnesses may recapture multiple times against one anchor.
- It keeps historical audit meaning clean: `session_presence_captures` remains a signer capture, `session_presence_anchors` is the ENP baseline.

Table shape:

```typescript
export const sessionPresenceAnchors = createTable(
	"session_presence_anchors",
	t => ({
		id: t.text("id").primaryKey().default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		latitude: t.doublePrecision("latitude").notNull(),
		longitude: t.doublePrecision("longitude").notNull(),
		accuracyMeters: t.doublePrecision("accuracy_meters"),
		locationVerified: t.boolean("location_verified").notNull().default(false),
		livenessPassed: t.boolean("liveness_passed").notNull().default(false),
		status: t.text("status").notNull().default("active").$type<"active" | "stale" | "replaced">(),
		capturedAt: t.timestamp("captured_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("session_presence_anchor_appointment_uq").on(t.appointmentId),
		index("session_presence_anchor_enp_idx").on(t.enpUserId),
		index("session_presence_anchor_captured_at_idx").on(t.capturedAt),
	]
)
```

Add `sessionPresenceAnchors` to the Drizzle relations/schema object.

## Task 1: Contract for ENP Anchor Presence

**Files:**
- Modify: `packages/contracts/src/modules/v1/sessions/session-presence.schema.ts`
- Modify: `packages/contracts/src/modules/v1/sessions/session-presence.contract.ts`

**Interfaces:**
- Consumes: existing `CapturePresenceInputSchema`, `PresenceBlockedReasonEnum`
- Produces:
  - `CapturePresenceAnchorInputSchema`
  - `PresenceAnchorStatusInputSchema`
  - `PresenceAnchorStatusResultSchema`
  - `PresenceAnchorCaptureResultSchema`
  - `session.presence.captureEnpAnchor`
  - `session.presence.getEnpAnchorStatus`

- [ ] **Step 1: Write contract schema changes**

Add this to `session-presence.schema.ts`:

```typescript
export const PresenceAnchorBlockedReasonEnum = z.enum([
	"anchor_missing",
	"anchor_stale",
	"enp_liveness_missing",
	"enp_location_missing",
	"gps_accuracy_low",
])

export const CapturePresenceAnchorInputSchema = CapturePresenceInputSchema

export const PresenceAnchorStatusInputSchema = z.object({
	appointmentId: z.string().uuid(),
})

export const PresenceAnchorStatusResultSchema = z.object({
	anchorCaptured: z.boolean(),
	anchorFresh: z.boolean(),
	anchorCapturedAt: z.string().datetime().nullable(),
	radiusMeters: z.number(),
	freshnessTtlMinutes: z.number(),
	blockedReason: PresenceAnchorBlockedReasonEnum.nullable(),
})

export const PresenceAnchorCaptureResultSchema = PresenceAnchorStatusResultSchema.extend({
	captured: z.boolean(),
})

export type PresenceAnchorBlockedReason = z.infer<typeof PresenceAnchorBlockedReasonEnum>
export type CapturePresenceAnchorInput = z.infer<typeof CapturePresenceAnchorInputSchema>
export type PresenceAnchorStatusInput = z.infer<typeof PresenceAnchorStatusInputSchema>
export type PresenceAnchorStatusResult = z.infer<typeof PresenceAnchorStatusResultSchema>
export type PresenceAnchorCaptureResult = z.infer<typeof PresenceAnchorCaptureResultSchema>
```

- [ ] **Step 2: Add oRPC procedures**

Add imports in `session-presence.contract.ts` and extend `sessionPresenceContract`:

```typescript
captureEnpAnchor: oc
	.route({
		method: "POST",
		path: "/sessions/presence/enp-anchor",
		summary: "Capture ENP anchor location before IEN in-person signing starts",
		tags: ["Sessions"],
	})
	.input(CapturePresenceAnchorInputSchema)
	.output(PresenceAnchorCaptureResultSchema),

getEnpAnchorStatus: oc
	.route({
		method: "GET",
		path: "/sessions/presence/enp-anchor/status",
		summary: "Read ENP anchor readiness for IEN in-person signing",
		tags: ["Sessions"],
	})
	.input(PresenceAnchorStatusInputSchema)
	.output(PresenceAnchorStatusResultSchema),
```

- [ ] **Step 3: Verify contracts**

Run:

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/contracts build
```

Expected: both pass.

- [ ] **Step 4: Commit**

```bash
git add packages/contracts/src/modules/v1/sessions/session-presence.schema.ts packages/contracts/src/modules/v1/sessions/session-presence.contract.ts
git commit -m "Add IEN ENP anchor presence contract"
```

## Task 2: Database Anchor Table

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: generated migration under `packages/db/src/migrations/`

**Interfaces:**
- Consumes: `appointments`, `users`
- Produces: `sessionPresenceAnchors` table export.

- [ ] **Step 1: Add the table**

Add the `sessionPresenceAnchors` table shown in the Data Model Decision section near `sessionPresenceCaptures`.

- [ ] **Step 2: Add it to schema exports/relations**

In `packages/db/src/schema.ts`, include `sessionPresenceAnchors` wherever `schema` is composed and add relations matching existing style:

```typescript
sessionPresenceAnchors: {
	appointment: r.one.appointments({
		from: r.sessionPresenceAnchors.appointmentId,
		to: r.appointments.id,
	}),
	enp: r.one.users({
		from: r.sessionPresenceAnchors.enpUserId,
		to: r.users.id,
	}),
},
```

- [ ] **Step 3: Generate migration**

Run:

```bash
pnpm db:generate
```

Expected: a migration creates `session_presence_anchors` with unique appointment index and lookup indexes.

- [ ] **Step 4: Verify DB package**

Run:

```bash
pnpm --filter @repo/db typecheck
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/schema.ts packages/db/src/migrations
git commit -m "Add session presence anchor storage"
```

## Task 3: Backend Anchor Capture and Evaluation

**Files:**
- Modify: `apps/backend/src/config/env.config.ts`
- Modify: `apps/backend/src/modules/v1/sessions/session-presence.service.ts`
- Modify: `apps/backend/src/modules/v1/sessions/session-presence.controller.ts`
- Test: `apps/backend/src/modules/v1/sessions/session-presence.service.spec.ts`

**Interfaces:**
- Consumes:
  - `sessionPresenceAnchors`
  - `getRecentAllowedLocationAudit(userId, appointmentId)`
  - `calculateDistanceKm(lat1, lng1, lat2, lng2)`
- Produces:
  - `captureEnpAnchor(ctx, input): Promise<PresenceAnchorCaptureResult>`
  - `getEnpAnchorStatus(ctx, appointmentId): Promise<PresenceAnchorStatusResult>`
  - `evaluateAnchorPresenceGate(userId, appointmentId): Promise<PresenceStatusResult>`

- [ ] **Step 1: Set default radius to 50m**

Change env default in `env.config.ts`:

```typescript
/** Max distance (metres) between a signer and the ENP anchor for in-person IEN signing. */
SESSION_PROXIMITY_MAX_M: z.coerce.number().positive().default(50),
```

Keep the env name to avoid extra deployment configuration churn.

- [ ] **Step 2: Write service tests first**

Add tests for:

```typescript
it("captures an ENP anchor only for the appointment ENP", async () => {})
it("rejects ENP anchor capture when liveness is missing", async () => {})
it("rejects ENP anchor capture when recent location verification is missing", async () => {})
it("opens the client gate when client capture is within 50m of ENP anchor", async () => {})
it("blocks the client gate when client capture is more than 50m from ENP anchor", async () => {})
it("blocks client signing when ENP anchor is missing", async () => {})
```

Use existing Drizzle mock helpers in nearby specs. For distance fixtures:

```typescript
const ENP_LAT = 14.5547
const ENP_LNG = 121.0244
const WITHIN_50M_LAT = 14.55495
const WITHIN_50M_LNG = 121.0244
const OUTSIDE_50M_LAT = 14.5558
const OUTSIDE_50M_LNG = 121.0244
```

- [ ] **Step 3: Add anchor status helpers**

In `session-presence.service.ts`, add:

```typescript
const SESSION_PRESENCE_ANCHOR_AUDIT_EVENT = "session_presence_anchor_capture"

function anchorBlockedReason(anchor: { captured: boolean; fresh: boolean; livenessPassed: boolean; locationVerified: boolean }): PresenceAnchorBlockedReason | null {
	if (!anchor.captured) return "anchor_missing"
	if (!anchor.livenessPassed) return "enp_liveness_missing"
	if (!anchor.locationVerified) return "enp_location_missing"
	if (!anchor.fresh) return "anchor_stale"
	return null
}
```

- [ ] **Step 4: Implement ENP anchor access**

Add a private helper:

```typescript
function assertEnpForAppointment(userId: string, apt: AppointmentParties): void {
	if (userId !== apt.enpUserId) {
		throw new ORPCError("FORBIDDEN", { message: "Only the assigned ENP can capture the signing location anchor." })
	}
	if (apt.kind !== "quicksign" || apt.sessionMode !== "in_person") {
		throw new ORPCError("BAD_REQUEST", { message: "ENP location anchor applies only to in-person QuickSign IEN sessions." })
	}
}
```

- [ ] **Step 5: Implement `captureEnpAnchor`**

The method must:
- require auth
- load appointment
- require `ctx.userId === apt.enpUserId`
- enforce GPS accuracy using `SESSION_GPS_MAX_ACCURACY_M`
- require liveness pass via `hasLivenessPass`
- require recent allowed location audit via `getRecentAllowedLocationAudit`
- upsert `sessionPresenceAnchors` by appointment
- mark previous row `replaced` automatically through the upsert set
- emit an audit row with `eventType: "session_presence_anchor_capture"`
- return status result

Core implementation:

```typescript
async captureEnpAnchor(
	ctx: QlegalSessionContext | null,
	input: CapturePresenceAnchorInput
): Promise<PresenceAnchorCaptureResult> {
	if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	const apt = await loadAppointmentParties(input.appointmentId)
	assertEnpForAppointment(ctx.userId, apt)

	const maxAccuracy = env.SESSION_GPS_MAX_ACCURACY_M
	if (input.accuracyMeters !== undefined && input.accuracyMeters > maxAccuracy) {
		throw new ORPCError("BAD_REQUEST", {
			message: `GPS accuracy is ${input.accuracyMeters.toFixed(1)}m, above the ${maxAccuracy}m threshold. Move to an open area and retry.`,
		})
	}

	if (!(await hasLivenessPass(ctx.userId, input.appointmentId))) {
		throw new ORPCError("BAD_REQUEST", { message: "Complete the liveness check before capturing the ENP location anchor." })
	}
	if ((await getRecentAllowedLocationAudit(ctx.userId, input.appointmentId)) === null) {
		throw new ORPCError("BAD_REQUEST", { message: "Verify your location before capturing the ENP location anchor." })
	}

	const now = new Date()
	await db.insert(sessionPresenceAnchors).values({
		id: randomUUID(),
		appointmentId: input.appointmentId,
		enpUserId: ctx.userId,
		latitude: input.latitude,
		longitude: input.longitude,
		accuracyMeters: input.accuracyMeters ?? null,
		locationVerified: true,
		livenessPassed: true,
		status: "active",
		capturedAt: now,
		updatedAt: now,
	}).onConflictDoUpdate({
		target: [sessionPresenceAnchors.appointmentId],
		set: {
			enpUserId: ctx.userId,
			latitude: input.latitude,
			longitude: input.longitude,
			accuracyMeters: input.accuracyMeters ?? null,
			locationVerified: true,
			livenessPassed: true,
			status: "active",
			capturedAt: now,
			updatedAt: now,
		},
	})

	await this.emitAnchorAudit(ctx, input)
	const status = await this.getEnpAnchorStatus(ctx, input.appointmentId)
	return { ...status, captured: true }
}
```

- [ ] **Step 6: Implement `getEnpAnchorStatus`**

It should use `SESSION_PRESENCE_TTL_MIN` for freshness:

```typescript
async getEnpAnchorStatus(
	ctx: QlegalSessionContext | null,
	appointmentId: string
): Promise<PresenceAnchorStatusResult> {
	if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	const apt = await loadAppointmentParties(appointmentId)
	await assertPresenceAccess(ctx.userId, apt, appointmentId)
	const [anchor] = await db.select().from(sessionPresenceAnchors).where(eq(sessionPresenceAnchors.appointmentId, appointmentId)).limit(1)
	const fresh = isFresh(anchor?.capturedAt, presenceTtlMs())
	const state = {
		captured: Boolean(anchor),
		fresh,
		livenessPassed: anchor?.livenessPassed ?? false,
		locationVerified: anchor?.locationVerified ?? false,
	}
	return {
		anchorCaptured: state.captured,
		anchorFresh: state.fresh,
		anchorCapturedAt: anchor?.capturedAt?.toISOString() ?? null,
		radiusMeters: env.SESSION_PROXIMITY_MAX_M,
		freshnessTtlMinutes: env.SESSION_PRESENCE_TTL_MIN,
		blockedReason: anchorBlockedReason(state),
	}
}
```

- [ ] **Step 7: Update presence evaluation to use ENP anchor for sequential IEN QuickSign**

Replace the current `sequentialIenQuicksign` self-only shortcut with:
- ENP role: self capture can open after own liveness/location, because anchor capture already represents ENP presence.
- client/witness role: require anchor, self liveness/location, fresh self capture, and distance <= `SESSION_PROXIMITY_MAX_M`.

Add `anchor` to the returned `counterpart` concept without exposing raw coordinates:

```typescript
if (sequentialIenQuicksign && role !== "enp") {
	const [anchor] = await db.select().from(sessionPresenceAnchors).where(eq(sessionPresenceAnchors.appointmentId, appointmentId)).limit(1)
	if (myRow && anchor) {
		distanceMeters = Math.round(calculateDistanceKm(myRow.latitude, myRow.longitude, anchor.latitude, anchor.longitude) * 1000)
		withinRadius = devRelaxProximity ? true : distanceMeters <= radiusMeters
	}
	gateOpen = selfReady && Boolean(anchor) && isFresh(anchor?.capturedAt, ttlMs) && withinRadius === true
	if (!gateOpen) {
		if (!selfReady) blockedReason = selfBlockedReason(self)
		else if (!anchor) blockedReason = "counterpart_absent"
		else if (!isFresh(anchor.capturedAt, ttlMs)) blockedReason = "counterpart_stale"
		else if (withinRadius === false) blockedReason = "too_far"
		else blockedReason = "counterpart_absent"
	}
}
```

Later, rename UI copy for sequential IEN so `counterpart_absent` means “ENP anchor missing.”

- [ ] **Step 8: Add controller methods**

In `session-presence.controller.ts`:

```typescript
@Implement(v1.session.presence.captureEnpAnchor)
async captureEnpAnchor(@Session() session: UserSession) {
	return implement(v1.session.presence.captureEnpAnchor).handler(async ({ input, context }) => {
		requireAuthSession(session)
		const qlegal = resolveQlegalContext(context, session)
		return this.service.captureEnpAnchor(qlegal, input)
	})
}

@Implement(v1.session.presence.getEnpAnchorStatus)
async getEnpAnchorStatus(@Session() session: UserSession) {
	return implement(v1.session.presence.getEnpAnchorStatus).handler(async ({ input, context }) => {
		requireAuthSession(session)
		const qlegal = resolveQlegalContext(context, session)
		return this.service.getEnpAnchorStatus(qlegal, input.appointmentId)
	})
}
```

- [ ] **Step 9: Verify backend tests**

Run:

```bash
pnpm --filter @repo/backend test -- session-presence.service.spec.ts
pnpm --filter @repo/backend typecheck
```

Expected: focused tests pass. Full typecheck may expose unrelated existing errors; if so, document them and run focused lint/type checks on changed files.

- [ ] **Step 10: Commit**

```bash
git add apps/backend/src/config/env.config.ts apps/backend/src/modules/v1/sessions/session-presence.service.ts apps/backend/src/modules/v1/sessions/session-presence.controller.ts apps/backend/src/modules/v1/sessions/session-presence.service.spec.ts
git commit -m "Enforce ENP anchor proximity for IEN presence"
```

## Task 4: Backend Signing URL Hard Block

**Files:**
- Modify: `apps/backend/src/modules/v1/ien-attestation/ien-attestation.service.ts`
- Test: `apps/backend/src/modules/v1/ien-attestation/ien-attestation.service.spec.ts`

**Interfaces:**
- Consumes: `isPresenceGateOpenForUser(userId, appointmentId)`
- Produces: blocking behavior in `resolveSignUrl()`.

- [ ] **Step 1: Write tests**

Add cases:

```typescript
it("does not mint a principal sign URL when anchor proximity gate is closed", async () => {})
it("mints a principal sign URL when anchor proximity gate is open", async () => {})
it("requires ENP presence before minting ENP sign URL", async () => {})
```

Mock `isPresenceGateOpenForUser` to return `false` and assert the thrown message:

```typescript
await expect(service.resolveSignUrl(ctx, appointmentId, documentFileId, "principal")).rejects.toMatchObject({
	code: "BAD_REQUEST",
})
```

- [ ] **Step 2: Keep enforcement centralized**

If Task 3 updates `isPresenceGateOpenForUser()` to evaluate anchor proximity, minimal code is needed here. Keep the existing check and update the message:

```typescript
message:
	"Complete your in-person presence check near the ENP before opening the document to sign.",
```

- [ ] **Step 3: Verify**

Run:

```bash
pnpm --filter @repo/backend test -- ien-attestation.service.spec.ts
```

- [ ] **Step 4: Commit**

```bash
git add apps/backend/src/modules/v1/ien-attestation/ien-attestation.service.ts apps/backend/src/modules/v1/ien-attestation/ien-attestation.service.spec.ts
git commit -m "Block IEN sign URLs outside ENP proximity"
```

## Task 5: Frontend Hooks

**Files:**
- Modify: `apps/web/features/appointments/api/session-presence.hooks.ts`

**Interfaces:**
- Produces:
  - `useEnpAnchorStatusQuery(appointmentId, options?)`
  - `useCaptureEnpAnchorMutation()`

- [ ] **Step 1: Add hooks**

```typescript
export function useEnpAnchorStatusQuery(
	appointmentId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery({
		...api.session.presence.getEnpAnchorStatus.queryOptions({
			input: { appointmentId: appointmentId ?? "__none__" },
		}),
		enabled: Boolean(appointmentId) && (options?.enabled ?? true),
		staleTime: 5_000,
		refetchInterval: query => {
			const data = query.state.data as { anchorCaptured?: boolean; anchorFresh?: boolean } | undefined
			if (data?.anchorCaptured && data.anchorFresh) return false
			return 4_000
		},
	})
}

export function useCaptureEnpAnchorMutation() {
	return useMutation({
		...api.session.presence.captureEnpAnchor.mutationOptions(),
	})
}
```

- [ ] **Step 2: Verify web typecheck**

Run:

```bash
pnpm --filter @repo/web typecheck
```

- [ ] **Step 3: Commit**

```bash
git add apps/web/features/appointments/api/session-presence.hooks.ts
git commit -m "Add ENP anchor presence hooks"
```

## Task 6: ENP Anchor Capture UI Before Signing Initiation

**Files:**
- Create: `apps/web/features/quicksign/components/enp-location-anchor-card.tsx`
- Modify: `apps/web/features/quicksign/components/step-plot-fields.tsx`
- Modify: `apps/web/features/quicksign/components/ien-review-document-card.tsx`

**Interfaces:**
- Consumes:
  - `LobbyHypervergeLivenessCheck`
  - `LobbyLocationBlocker`
  - `useCaptureEnpAnchorMutation`
  - `useEnpAnchorStatusQuery`
- Produces:
  - `EnpLocationAnchorCard({ appointmentId, enabled, onReady })`

- [ ] **Step 1: Create `EnpLocationAnchorCard`**

Core behavior:
- Render only for in-person IEN ENP flow.
- Require liveness first.
- Reuse `LobbyLocationBlocker` for verified location.
- After location verified, call browser `navigator.geolocation.getCurrentPosition`.
- Submit coordinates to `captureEnpAnchor`.
- Call `onReady(true)` when the server reports fresh anchor.

Component skeleton:

```tsx
"use client"

import * as React from "react"
import { MapPinFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useCaptureEnpAnchorMutation,
	useEnpAnchorStatusQuery,
} from "@/features/appointments/api/session-presence.hooks"
import { LobbyHypervergeLivenessCheck } from "@/features/appointments/components/lobby-hyperverge-liveness-check"
import { LobbyLocationBlocker } from "@/features/sessions/components/lobby-location-blocker"

interface EnpLocationAnchorCardProps {
	appointmentId: string | undefined
	returnPath: string
	enabled: boolean
	onReady: (ready: boolean) => void
}
```

Use copy:
- Title: `Set signing location`
- Description: `Capture your verified location before sending signing links. Clients must be within 50m of this point when they sign.`
- Success: `Signing location set`
- Error: `Could not set signing location. Please retry.`

- [ ] **Step 2: Add the card before initiation in `step-plot-fields.tsx`**

For flows that already have an appointment id before initiating, render the card above the `Initiate Signing Process` button and disable the button until `anchorReady`.

If `step-plot-fields.tsx` does not yet have an appointment id at this stage, do not force anchor here. Instead, use Task 6 Step 3 in finalization, because finalization creates the appointment. Document this in the code with one short comment:

```tsx
// Anchor capture requires an appointment id; finalization gates it for newly created sessions.
```

- [ ] **Step 3: Gate finalization in `ien-review-document-card.tsx`**

Before `finalizeMeeting.mutateAsync`, ensure anchor readiness. Since finalization creates the appointment for some flows, this may require a two-phase UX:

1. If project has no `appointmentId`, call finalize once only after plot done to create session but do not send client link until anchor is captured.
2. If backend finalize currently sends the client link immediately, move the backend send-link side effect behind an anchor check in Task 7 instead.

Preferred approach: backend finalization refuses sending links without anchor if appointment already exists; UI shows the anchor card once appointment exists.

- [ ] **Step 4: Verify UI**

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web exec eslint --flag unstable_native_nodejs_ts_config features/quicksign/components/enp-location-anchor-card.tsx features/quicksign/components/step-plot-fields.tsx features/quicksign/components/ien-review-document-card.tsx features/appointments/api/session-presence.hooks.ts
```

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/quicksign/components/enp-location-anchor-card.tsx apps/web/features/quicksign/components/step-plot-fields.tsx apps/web/features/quicksign/components/ien-review-document-card.tsx
git commit -m "Require ENP signing location before IEN links"
```

## Task 7: Backend Link-Sending Flow Protection

**Files:**
- Modify: `apps/backend/src/modules/v1/quicksign/quicksign.service.ts`
- Test: `apps/backend/src/modules/v1/quicksign/quicksign.service.spec.ts`

**Interfaces:**
- Consumes: anchor status helper from `session-presence.service.ts`.
- Produces: no client/witness sign links are sent until an ENP anchor exists.

- [ ] **Step 1: Export a pure anchor readiness helper**

From `session-presence.service.ts`:

```typescript
export async function hasFreshEnpPresenceAnchor(appointmentId: string): Promise<boolean> {
	const [anchor] = await db.select().from(sessionPresenceAnchors).where(eq(sessionPresenceAnchors.appointmentId, appointmentId)).limit(1)
	return Boolean(anchor?.locationVerified && anchor.livenessPassed && isFresh(anchor.capturedAt, presenceTtlMs()))
}
```

- [ ] **Step 2: Require anchor before sending links**

In `quicksign.service.ts`, before any code path that emails/messages principal or witness IEN sign links for in-person sessions:

```typescript
if (apt.sessionMode === "in_person" && apt.kind === "quicksign") {
	if (!(await hasFreshEnpPresenceAnchor(apt.id))) {
		throwQuicksign(
			"INVALID_STATE",
			"Set the ENP signing location before sending IEN signing links."
		)
	}
}
```

Apply this to:
- primary finalize/send link path around `finalizeMeeting`/`finalizeInPersonMeeting`
- witness handoff link sending after principal signs
- any review multi-document send-link preparation path

- [ ] **Step 3: Test**

Add test cases:

```typescript
it("does not send principal links until ENP anchor is captured", async () => {})
it("does not send witness handoff links until ENP anchor is captured", async () => {})
```

- [ ] **Step 4: Verify**

Run:

```bash
pnpm --filter @repo/backend test -- quicksign.service.spec.ts
```

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1/quicksign/quicksign.service.ts apps/backend/src/modules/v1/quicksign/quicksign.service.spec.ts apps/backend/src/modules/v1/sessions/session-presence.service.ts
git commit -m "Prevent IEN link sending before ENP anchor"
```

## Task 8: Client/Witness Presence UI Copy and Distance Feedback

**Files:**
- Modify: `apps/web/features/appointments/components/ien-presence-gate.tsx`
- Test: `apps/web/features/appointments/components/principal-ien-signing-card.test.tsx` or add a focused component test if an existing harness fits.

**Interfaces:**
- Consumes: `PresenceStatusResult.blockedReason`, `distanceMeters`, `radiusMeters`
- Produces: clearer blocked messages.

- [ ] **Step 1: Add copy helper**

In `ien-presence-gate.tsx`:

```typescript
function presenceBlockedCopy(presence: PresenceStatusResult | undefined, role: IenAttestationRole): string | null {
	if (!presence?.blockedReason) return null
	if (presence.blockedReason === "too_far") {
		return `You are ${presence.distanceMeters ?? "more than 50"}m from the ENP signing location. Move within ${presence.radiusMeters}m and retry.`
	}
	if (presence.blockedReason === "counterpart_absent" && role !== "enp") {
		return "The ENP has not set the signing location yet."
	}
	if (presence.blockedReason === "counterpart_stale" && role !== "enp") {
		return "The ENP signing location has expired. Ask the ENP to capture it again."
	}
	if (presence.blockedReason === "self_stale") {
		return "Your location check expired. Retry presence capture."
	}
	return null
}
```

- [ ] **Step 2: Render the blocked copy**

Below capture status:

```tsx
{presenceBlockedCopy(presence, role) ? (
	<p className="text-muted-foreground text-sm" role="status">
		{presenceBlockedCopy(presence, role)}
	</p>
) : null}
```

- [ ] **Step 3: Verify**

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web exec eslint --flag unstable_native_nodejs_ts_config features/appointments/components/ien-presence-gate.tsx
```

- [ ] **Step 4: Commit**

```bash
git add apps/web/features/appointments/components/ien-presence-gate.tsx
git commit -m "Clarify IEN proximity gate feedback"
```

## Task 9: End-to-End Manual QA

**Files:**
- No code changes unless defects are found.

**Interfaces:**
- Verifies full user flow.

- [ ] **Step 1: Start local services**

Run:

```bash
pnpm dev
```

- [ ] **Step 2: Prepare test accounts**

Use existing seed/promote scripts if needed:

```bash
pnpm --filter @repo/db db:promote-enp
```

- [ ] **Step 3: Happy path**

Manual flow:
1. ENP creates in-person IEN QuickSign.
2. ENP plots fields.
3. ENP completes liveness/location.
4. ENP captures signing location anchor.
5. Client opens sign link on a device physically near ENP.
6. Client completes liveness/location.
7. Client is allowed into signing.

Expected:
- ENP sees `Signing location set`.
- Client signing opens only after presence capture.
- Audit rows include `session_location_verify`, `session_presence_anchor_capture`, and `session_presence_verify`.

- [ ] **Step 4: Too-far path**

Using database or browser geolocation override, submit a client coordinate more than 50m from the anchor.

Expected:
- Client sign URL is not minted.
- UI says they must move within 50m.
- Backend returns `BAD_REQUEST` if `resolveSignUrl` is called directly.

- [ ] **Step 5: Missing anchor path**

Try sending signing links without capturing anchor.

Expected:
- ENP cannot send links.
- Backend returns `Set the ENP signing location before sending IEN signing links.`

- [ ] **Step 6: Stale anchor path**

Temporarily set `SESSION_PRESENCE_TTL_MIN=1`, capture anchor, wait beyond TTL, then try signing.

Expected:
- Client is blocked and ENP must recapture anchor.

- [ ] **Step 7: Final quality gate**

Run:

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/contracts build
pnpm --filter @repo/db typecheck
pnpm --filter @repo/backend test -- session-presence.service.spec.ts ien-attestation.service.spec.ts quicksign.service.spec.ts
pnpm --filter @repo/web typecheck
```

Expected: all focused checks pass. If full backend typecheck still has unrelated existing errors, list them in the final implementation notes with file/line references.

## Self-Review

- Spec coverage: ENP anchor before signing is covered by Tasks 6 and 7. Client 50m block is covered by Tasks 3, 4, and 8. Reusing current location verification is covered by Tasks 3 and 6. Avoiding Google Maps for proximity is explicit in Global Constraints and implemented via `calculateDistanceKm()`.
- Placeholder scan: no TBD/TODO/fill-in steps remain. Test bodies list exact cases and fixtures; implementers should fill only repository-specific mock plumbing.
- Type consistency: schema names, service method names, hook names, and contract route names match across tasks.

