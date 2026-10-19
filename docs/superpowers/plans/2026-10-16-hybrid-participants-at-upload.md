# Hybrid Participants at Upload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On hybrid sessions, the client chooses additional participants (witness/principal, email, IEN/REN) at upload; the ENP reviews and edits them before sending the quote; the client edits and confirms (checkbox) on the quote; payment locks the setup and triggers delivery.

**Architecture:** Participants live on `document_review_requests` (`hybrid_participants` jsonb + confirmed/locked timestamps). Pure helpers in `@repo/contracts` (default-opposite mode, validation, slot alignment). One new oRPC endpoint saves participants (ENP or client). At payment finalize the review is locked and `bootstrapQuicksignAfterQuoteFinalize` provisions guest invites: REN gets meeting link by email plus Qchat DM; IEN keeps the existing plot-complete flow (`QuicksignService.sendHybridPlotCompleteLinks`, which already emails and DMs).

**Tech Stack:** TypeScript monorepo (pnpm), NestJS + oRPC + Drizzle (backend, jest), Next.js (web, vitest), zod contracts (vitest).

Spec: `docs/superpowers/specs/2026-10-16-hybrid-participants-at-upload-design.md`

## Global Constraints

- Hybrid session mode only; `remote` and `in_person` behavior unchanged.
- Mode labels everywhere: exactly `Hybrid - REN` and `Hybrid - IEN`.
- Default participant mode is the opposite of the client's own mode (client `in_person` gives `remote`; client `remote` gives `in_person`). Rows with `modeEdited: true` are never auto-flipped.
- Participants never choose their own mode.
- Client must tick "I confirm the signing setup" before accept or pay; backend verifies.
- Participant setup is locked at payment (`hybridSetupLockedAt`). The client's own mode stays editable until ENP plot-complete (`appointments.hybridSignersLockedAt`).
- REN link: email plus Qchat DM on payment. IEN link: email plus Qchat DM after ENP plots (existing code). Qchat is skipped for participants with no account; email still sent.
- Max 10 participants (matches existing `SaveHybridSignerSetupInput`).
- Quote fees are ENP-set per file and do not depend on seat count; "re-price" in the spec means the signer slots on the quote are re-aligned to the participant list (no fee formula change).
- Commits: plain messages, no co-author trailer.

## File Structure

- Create `packages/contracts/src/modules/v1/appointments/hybrid-participants.ts` + `.test.ts`: schema, defaults, validation, slot alignment.
- Modify `packages/contracts/src/index.ts`: export the above.
- Modify `packages/db/src/schema.ts` (`documentReviewRequests`): 3 columns. Create migration under `packages/db/src/migrations/`.
- Modify `packages/contracts/src/modules/v1/document-review-requests/document-review-requests.schema.ts` + `.contract.ts`: create input, output, save endpoint, accept confirm flag.
- Modify `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.ts`: create, save participants, sendQuote alignment, accept gate, bootstrap provisioning.
- Create `apps/backend/src/modules/v1/document-review-requests/lib/hybrid-participants.ts` + `.spec.ts`: pure backend guards.
- Modify `apps/backend/src/modules/v1/document-review-requests/lib/finalize-document-review-quote-payment.ts` (+ spec): set `hybridSetupLockedAt`.
- Modify `apps/backend/src/modules/v1/sessions/hybrid-signer-setup.service.ts` (+ spec): `provisionFromReview`, restrict legacy guest invite.
- Create `apps/web/features/document-review/components/hybrid-participants-editor.tsx` + test.
- Modify web: `upload-mode-section.tsx`, upload forms, `enp-review-document-dialog.tsx`, `document-review-detail-page-content.tsx`, `hybrid-signer-setup-card.tsx`, guest appearance choice UI.

---

### Task 1: Pure participant helpers (contracts)

**Files:**
- Create: `packages/contracts/src/modules/v1/appointments/hybrid-participants.ts`
- Test: `packages/contracts/src/modules/v1/appointments/hybrid-participants.test.ts`
- Modify: `packages/contracts/src/index.ts` (add export block next to the `session-mode.js` exports near line 202)

**Interfaces:**
- Produces:
  - `HybridParticipantSchema`, `type HybridParticipant = { role: "principal" | "witness"; email: string; appearanceMode: "in_person" | "remote"; modeEdited: boolean }`
  - `oppositeAppearance(mode): SignerAppearanceMode`
  - `newHybridParticipant(args: { role; email; clientMode }): HybridParticipant`
  - `syncParticipantsToClientMode(participants, clientMode): HybridParticipant[]`
  - `validateHybridParticipants(participants, reservedEmails?: string[]): string | null`
  - `participantSeatRoles(participants): ("principal" | "witness")[]`
  - `alignSlotsWithParticipants(slots, participants, fallbackScheduledAt): SessionSignerSlot[]`
  - `HYBRID_MODE_LABEL: Record<SignerAppearanceMode, string>`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest"

import {
	alignSlotsWithParticipants,
	HYBRID_MODE_LABEL,
	newHybridParticipant,
	oppositeAppearance,
	participantSeatRoles,
	syncParticipantsToClientMode,
	validateHybridParticipants,
} from "./hybrid-participants"

describe("hybrid participants", () => {
	it("defaults to the opposite of the client's mode", () => {
		expect(oppositeAppearance("in_person")).toBe("remote")
		expect(oppositeAppearance("remote")).toBe("in_person")
		const p = newHybridParticipant({ role: "witness", email: "A@x.com", clientMode: "in_person" })
		expect(p).toEqual({
			role: "witness",
			email: "a@x.com",
			appearanceMode: "remote",
			modeEdited: false,
		})
	})

	it("flips only unedited rows when the client mode changes", () => {
		const rows = [
			{ role: "witness" as const, email: "a@x.com", appearanceMode: "remote" as const, modeEdited: false },
			{ role: "witness" as const, email: "b@x.com", appearanceMode: "remote" as const, modeEdited: true },
		]
		const next = syncParticipantsToClientMode(rows, "remote")
		expect(next.map(r => r.appearanceMode)).toEqual(["in_person", "remote"])
	})

	it("rejects duplicates, reserved emails and more than 10 rows", () => {
		const row = (email: string) =>
			newHybridParticipant({ role: "witness", email, clientMode: "in_person" })
		expect(validateHybridParticipants([row("a@x.com"), row("A@x.com")])).toMatch(/more than once/)
		expect(validateHybridParticipants([row("c@x.com")], ["c@x.com"])).toMatch(/already/)
		expect(
			validateHybridParticipants(Array.from({ length: 11 }, (_, i) => row(`u${i}@x.com`)))
		).toMatch(/at most 10/)
		expect(validateHybridParticipants([row("ok@x.com")])).toBeNull()
	})

	it("aligns quote slots to participant seats, keeping existing times", () => {
		const slots = [
			{ role: "enp" as const, scheduledAt: "2026-11-01T01:00:00.000Z" },
			{ role: "principal" as const, scheduledAt: "2026-11-01T01:00:00.000Z" },
		]
		const participants = [
			newHybridParticipant({ role: "witness", email: "w@x.com", clientMode: "in_person" }),
			newHybridParticipant({ role: "principal", email: "p@x.com", clientMode: "in_person" }),
		]
		expect(participantSeatRoles(participants)).toEqual(["witness", "principal"])
		const aligned = alignSlotsWithParticipants(slots, participants, "2026-11-02T00:00:00.000Z")
		expect(aligned.map(s => s.role)).toEqual(["enp", "principal", "witness", "principal"])
		expect(aligned[2]?.scheduledAt).toBe("2026-11-02T00:00:00.000Z")
		expect(aligned[1]?.scheduledAt).toBe("2026-11-01T01:00:00.000Z")
	})

	it("labels modes", () => {
		expect(HYBRID_MODE_LABEL.remote).toBe("Hybrid - REN")
		expect(HYBRID_MODE_LABEL.in_person).toBe("Hybrid - IEN")
	})
})
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm --filter @repo/contracts exec vitest run src/modules/v1/appointments/hybrid-participants.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

```ts
import { z } from "zod"

import type { SessionSignerSlot } from "../shared/schemas.js"
import type { SignerAppearanceMode } from "./session-mode.js"

export const MAX_HYBRID_PARTICIPANTS = 10

export const HYBRID_MODE_LABEL: Record<SignerAppearanceMode, string> = {
	in_person: "Hybrid - IEN",
	remote: "Hybrid - REN",
}

export const HybridParticipantSchema = z.object({
	role: z.enum(["principal", "witness"]),
	email: z.string().trim().toLowerCase().email(),
	appearanceMode: z.enum(["in_person", "remote"]),
	/** True once a person changed this row's mode by hand; auto-flip skips it. */
	modeEdited: z.boolean().default(false),
})
export type HybridParticipant = z.infer<typeof HybridParticipantSchema>

export const HybridParticipantsSchema = z.array(HybridParticipantSchema).max(MAX_HYBRID_PARTICIPANTS)

export function oppositeAppearance(mode: SignerAppearanceMode): SignerAppearanceMode {
	return mode === "in_person" ? "remote" : "in_person"
}

export function newHybridParticipant(args: {
	role: "principal" | "witness"
	email: string
	clientMode: SignerAppearanceMode
}): HybridParticipant {
	return {
		role: args.role,
		email: args.email.trim().toLowerCase(),
		appearanceMode: oppositeAppearance(args.clientMode),
		modeEdited: false,
	}
}

export function syncParticipantsToClientMode(
	participants: HybridParticipant[],
	clientMode: SignerAppearanceMode
): HybridParticipant[] {
	return participants.map(p =>
		p.modeEdited ? p : { ...p, appearanceMode: oppositeAppearance(clientMode) }
	)
}

export function validateHybridParticipants(
	participants: HybridParticipant[],
	reservedEmails: string[] = []
): string | null {
	if (participants.length > MAX_HYBRID_PARTICIPANTS) {
		return `You can add at most ${MAX_HYBRID_PARTICIPANTS} participants.`
	}
	const reserved = new Set(reservedEmails.map(e => e.trim().toLowerCase()))
	const seen = new Set<string>()
	for (const p of participants) {
		const email = p.email.trim().toLowerCase()
		if (seen.has(email)) return `${p.email} is listed more than once.`
		seen.add(email)
		if (reserved.has(email)) return `${p.email} is already the client or notary on this request.`
	}
	return null
}

export function participantSeatRoles(
	participants: HybridParticipant[]
): Array<"principal" | "witness"> {
	return participants.map(p => p.role)
}

/**
 * Quote signer slots = ENP + booking-client principal + one seat per participant.
 * Existing slot times are kept by position; new seats use the fallback time.
 */
export function alignSlotsWithParticipants(
	slots: SessionSignerSlot[],
	participants: HybridParticipant[],
	fallbackScheduledAt: string
): SessionSignerSlot[] {
	const wanted: SessionSignerSlot["role"][] = [
		"enp",
		"principal",
		...participantSeatRoles(participants),
	]
	return wanted.map((role, index) => ({
		role,
		scheduledAt: slots[index]?.scheduledAt ?? fallbackScheduledAt,
	}))
}
```

- [ ] **Step 4: Export from the package index**

Add to `packages/contracts/src/index.ts` (match the style of the existing `session-mode.js` export block):

```ts
export {
	alignSlotsWithParticipants,
	HYBRID_MODE_LABEL,
	HybridParticipantSchema,
	HybridParticipantsSchema,
	MAX_HYBRID_PARTICIPANTS,
	newHybridParticipant,
	oppositeAppearance,
	participantSeatRoles,
	syncParticipantsToClientMode,
	validateHybridParticipants,
} from "./modules/v1/appointments/hybrid-participants.js"
export type { HybridParticipant } from "./modules/v1/appointments/hybrid-participants.js"
```

- [ ] **Step 5: Run tests and typecheck**

Run: `pnpm --filter @repo/contracts exec vitest run src/modules/v1/appointments/hybrid-participants.test.ts` then `pnpm --filter @repo/contracts exec tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 6: Commit**

```bash
git add packages/contracts/src
git commit -m "feat(contracts): hybrid participant helpers"
```

---

### Task 2: DB columns and migration

**Files:**
- Modify: `packages/db/src/schema.ts` in `documentReviewRequests` (table starts ~line 4579), right after `clientAppearanceMode`.
- Create: `packages/db/src/migrations/20261016140000_hybrid_participants/migration.sql`

**Interfaces:**
- Produces: `documentReviewRequests.hybridParticipants`, `.hybridSetupConfirmedAt`, `.hybridSetupLockedAt`.

- [ ] **Step 1: Add columns to the schema**

```ts
		/** Hybrid only: additional principals/witnesses the client chose at upload (ENP/client may edit until paid). */
		hybridParticipants: t
			.jsonb("hybrid_participants")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<
				{
					role: "principal" | "witness"
					email: string
					appearanceMode: "in_person" | "remote"
					modeEdited: boolean
				}[]
			>(),
		/** Client ticked "I confirm the signing setup" on the quote; cleared whenever participants change. */
		hybridSetupConfirmedAt: t.timestamp("hybrid_setup_confirmed_at"),
		/** Set at quote payment; participants can no longer be edited. */
		hybridSetupLockedAt: t.timestamp("hybrid_setup_locked_at"),
```

- [ ] **Step 2: Write the migration (match style of `20261016130000_dms_batch_recovery/migration.sql`)**

```sql
ALTER TABLE public.document_review_requests
  ADD COLUMN IF NOT EXISTS hybrid_participants jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS hybrid_setup_confirmed_at timestamp,
  ADD COLUMN IF NOT EXISTS hybrid_setup_locked_at timestamp;
```

- [ ] **Step 3: Verify the schema compiles and drizzle sees no further diff**

Run: `pnpm --filter @repo/db exec tsc --noEmit`
Expected: no errors. (Do not run `generate` if it would also emit unrelated snapshots; the hand-written migration is the source of truth, as in prior migrations.)

- [ ] **Step 4: Commit**

```bash
git add packages/db/src
git commit -m "feat(db): hybrid participants columns on document review requests"
```

---

### Task 3: Contract schemas and routes

**Files:**
- Modify: `packages/contracts/src/modules/v1/document-review-requests/document-review-requests.schema.ts`
- Modify: `packages/contracts/src/modules/v1/document-review-requests/document-review-requests.contract.ts`
- Modify: `packages/contracts/src/index.ts` (export new schema/type)

**Interfaces:**
- Consumes: `HybridParticipantsSchema` (Task 1).
- Produces:
  - `DocumentReviewRequestSchema` gains `hybridParticipants`, `hybridSetupConfirmedAt: string | null`, `hybridSetupLockedAt: string | null`.
  - `CreateDocumentReviewRequestSchema` gains `hybridParticipants` (optional, default `[]`).
  - `SaveHybridParticipantsSchema = { id: string; clientAppearanceMode?: SignerAppearanceMode; participants: HybridParticipant[]; confirm?: boolean }` and type `SaveHybridParticipants`.
  - `AcceptDocumentReviewQuoteSchema` gains `confirmHybridSetup: z.boolean().optional()`.
  - Route `saveHybridParticipants`: `POST /document-review-requests/{id}/hybrid-participants`, output `DocumentReviewRequestSchema`.

- [ ] **Step 1: Edit the schema file**

Add the import at the top: `import { HybridParticipantsSchema } from "../appointments/hybrid-participants.js"`.

In `DocumentReviewRequestSchema` (after `clientAppearanceMode`, ~line 269) add:

```ts
	/** Hybrid only: additional principals/witnesses and how each appears. */
	hybridParticipants: HybridParticipantsSchema.default([]),
	hybridSetupConfirmedAt: z.string().nullable().default(null),
	hybridSetupLockedAt: z.string().nullable().default(null),
```

In `CreateDocumentReviewRequestSchema` (after `clientAppearanceMode` ~line 376) add:

```ts
		/** Hybrid only: additional principals/witnesses with their IEN/REN setup. */
		hybridParticipants: HybridParticipantsSchema.optional().default([]),
```

In `AcceptDocumentReviewQuoteSchema` add:

```ts
	/** Hybrid: client confirms the signing setup before accepting or paying. */
	confirmHybridSetup: z.boolean().optional(),
```

After `AcceptDocumentReviewQuoteSchema` add:

```ts
export const SaveHybridParticipantsSchema = DocumentReviewRequestIdSchema.extend({
	/** Booking client's own mode; participants without `modeEdited` follow it. */
	clientAppearanceMode: SignerAppearanceModeEnum.optional(),
	participants: HybridParticipantsSchema,
	/** Client only: true means the client ticked the confirm checkbox with this exact setup. */
	confirm: z.boolean().optional(),
})
export type SaveHybridParticipants = z.infer<typeof SaveHybridParticipantsSchema>
```

- [ ] **Step 2: Add the route** in `document-review-requests.contract.ts`, next to `acceptQuote` (copy its `.route({...}).input(...).output(...)` shape exactly):

```ts
	saveHybridParticipants: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/hybrid-participants",
		})
		.input(SaveHybridParticipantsSchema)
		.output(DocumentReviewRequestSchema),
```

(Use the same builder identifier and `tags`/`summary` fields the neighbouring routes use; import `SaveHybridParticipantsSchema` alongside the others.)

- [ ] **Step 3: Export** `SaveHybridParticipantsSchema` and type `SaveHybridParticipants` wherever `AcceptDocumentReviewQuote` is exported in `packages/contracts/src/index.ts`.

- [ ] **Step 4: Typecheck**

Run: `pnpm --filter @repo/contracts exec tsc --noEmit && pnpm --filter @repo/contracts exec vitest run`
Expected: PASS. Backend and web will fail typecheck on the missing router implementation until Task 5; that is expected.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src
git commit -m "feat(contracts): hybrid participants on document review requests"
```

---

### Task 4: Persist participants on create + map to output

**Files:**
- Modify: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.ts` — `create` (line ~584; the insert that already writes `clientAppearanceMode` at ~769 and the `createByEnpWithQuote` insert ~999/1167), and the row-to-DTO mapper (search for where `clientAppearanceMode` is mapped to the response; grep `clientAppearanceMode:` near `shapeReview`/`toDto`).
- Create: `apps/backend/src/modules/v1/document-review-requests/lib/hybrid-participants.ts`, `.spec.ts`

**Interfaces:**
- Consumes: Task 1 helpers, Task 2 columns.
- Produces: `normalizeCreateParticipants(args: { sessionMode; clientAppearanceMode: SignerAppearanceMode | null; participants: HybridParticipant[]; reservedEmails: string[] }): HybridParticipant[]` (throws `Error` with the validation message; returns `[]` for non-hybrid).

- [ ] **Step 1: Failing test** `lib/hybrid-participants.spec.ts` (jest):

```ts
import { normalizeCreateParticipants } from "./hybrid-participants"

describe("normalizeCreateParticipants", () => {
	it("returns [] for non-hybrid sessions", () => {
		expect(
			normalizeCreateParticipants({
				sessionMode: "remote",
				clientAppearanceMode: null,
				participants: [{ role: "witness", email: "a@x.com", appearanceMode: "remote", modeEdited: false }],
				reservedEmails: [],
			})
		).toEqual([])
	})

	it("keeps hybrid participants and lowercases emails", () => {
		const out = normalizeCreateParticipants({
			sessionMode: "hybrid",
			clientAppearanceMode: "in_person",
			participants: [{ role: "witness", email: "A@X.com", appearanceMode: "remote", modeEdited: false }],
			reservedEmails: [],
		})
		expect(out).toEqual([
			{ role: "witness", email: "a@x.com", appearanceMode: "remote", modeEdited: false },
		])
	})

	it("throws on reserved email", () => {
		expect(() =>
			normalizeCreateParticipants({
				sessionMode: "hybrid",
				clientAppearanceMode: "in_person",
				participants: [{ role: "witness", email: "me@x.com", appearanceMode: "remote", modeEdited: false }],
				reservedEmails: ["me@x.com"],
			})
		).toThrow(/already/)
	})
})
```

- [ ] **Step 2: Run** `pnpm --filter backend exec jest src/modules/v1/document-review-requests/lib/hybrid-participants.spec.ts` (use the backend package name from `apps/backend/package.json`). Expected: FAIL.

- [ ] **Step 3: Implement** `lib/hybrid-participants.ts`:

```ts
import {
	validateHybridParticipants,
	type HybridParticipant,
	type SignerAppearanceMode,
} from "@repo/contracts"

export function normalizeCreateParticipants(args: {
	sessionMode: "remote" | "in_person" | "hybrid"
	clientAppearanceMode: SignerAppearanceMode | null
	participants: HybridParticipant[]
	reservedEmails: string[]
}): HybridParticipant[] {
	if (args.sessionMode !== "hybrid") return []
	const rows = args.participants.map(p => ({ ...p, email: p.email.trim().toLowerCase() }))
	const error = validateHybridParticipants(rows, args.reservedEmails)
	if (error) throw new Error(error)
	return rows
}
```

- [ ] **Step 4: Run test** — Expected: PASS.

- [ ] **Step 5: Wire into `create`.** In the `db.insert(documentReviewRequests).values({...})` call that sets `clientAppearanceMode: resolveClientAppearanceModeForSession(...)` (~line 769), add:

```ts
        hybridParticipants: participantsForInsert,
```

and before the insert compute (the client's email comes from the `users` row for `ctx.userId`; reuse the profile/user lookup already loaded in `create`, otherwise `select({ email: users.email }).from(users).where(eq(users.id, ctx.userId))`; the assigned ENP's email is added when `input.enpId` is set):

```ts
    let participantsForInsert: HybridParticipant[]
    try {
      participantsForInsert = normalizeCreateParticipants({
        sessionMode: input.sessionMode,
        clientAppearanceMode: resolveClientAppearanceModeForSession({
          sessionMode: input.sessionMode,
          preferred: input.clientAppearanceMode,
        }),
        participants: input.hybridParticipants ?? [],
        reservedEmails: [clientEmail, ...(enpEmail ? [enpEmail] : [])],
      })
    } catch (error) {
      throw new ORPCError("BAD_REQUEST", {
        message: error instanceof Error ? error.message : "Invalid participants",
      })
    }
```

Add imports for `HybridParticipant` and `normalizeCreateParticipants`. Leave `createByEnpWithQuote` without participants (ENP-initiated uploads keep the old post-payment path; see Task 7 guard).

- [ ] **Step 6: Map to output.** Where the row is converted to `DocumentReviewRequest` (grep `clientAppearanceMode: row.clientAppearanceMode` or the `shape` function), add:

```ts
      hybridParticipants: row.hybridParticipants ?? [],
      hybridSetupConfirmedAt: row.hybridSetupConfirmedAt?.toISOString() ?? null,
      hybridSetupLockedAt: row.hybridSetupLockedAt?.toISOString() ?? null,
```

- [ ] **Step 7: Typecheck and run** `pnpm --filter backend exec tsc --noEmit` and the backend jest spec for this folder. Expected: only the unimplemented `saveHybridParticipants` router error remains.

- [ ] **Step 8: Commit**

```bash
git add apps/backend/src/modules/v1/document-review-requests
git commit -m "feat(backend): store hybrid participants on review create"
```

---

### Task 5: Save participants, align quote slots, gate accept

**Files:**
- Modify: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.ts` (new method `saveHybridParticipants` near `acceptQuote` ~2216; edit `sendQuote` slot computation ~1880–2100; edit `acceptQuote` and `ensureQuoteAppointment` ~2182)
- Modify: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.controller.ts` (or router file; grep `acceptQuote` to find where the contract method is bound) to add `saveHybridParticipants`.
- Create/extend: `lib/hybrid-participants.ts` + spec with `assertHybridParticipantsEditable`, `assertHybridSetupConfirmed`.

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces (in `lib/hybrid-participants.ts`):
  - `assertHybridParticipantsEditable(row: { sessionMode; status; hybridSetupLockedAt: Date | null }, viewer: "enp" | "client"): void` — throws `Error` unless `sessionMode === "hybrid"`, `status` is `pending`/`quote_sent` (ENP: also `open` is not allowed), and not locked.
  - `assertHybridSetupConfirmed(row: { sessionMode; hybridParticipants: unknown[]; hybridSetupConfirmedAt: Date | null }, confirmFlag: boolean | undefined): boolean` — returns `true` when the row should be stamped confirmed now; throws when hybrid with participants and neither already confirmed nor `confirmFlag`.
- Service: `saveHybridParticipants(ctx, input: SaveHybridParticipants): Promise<DocumentReviewRequest>`.

- [ ] **Step 1: Failing tests** (append to `lib/hybrid-participants.spec.ts`):

```ts
import { assertHybridParticipantsEditable, assertHybridSetupConfirmed } from "./hybrid-participants"

describe("assertHybridParticipantsEditable", () => {
	const base = { sessionMode: "hybrid" as const, status: "pending", hybridSetupLockedAt: null }
	it("allows pending and quote_sent", () => {
		expect(() => assertHybridParticipantsEditable(base, "client")).not.toThrow()
		expect(() => assertHybridParticipantsEditable({ ...base, status: "quote_sent" }, "enp")).not.toThrow()
	})
	it("rejects locked, non-hybrid and paid", () => {
		expect(() => assertHybridParticipantsEditable({ ...base, hybridSetupLockedAt: new Date() }, "client")).toThrow(/locked/)
		expect(() => assertHybridParticipantsEditable({ ...base, sessionMode: "remote" as never }, "client")).toThrow(/hybrid/)
		expect(() => assertHybridParticipantsEditable({ ...base, status: "approved" }, "client")).toThrow(/locked/)
	})
})

describe("assertHybridSetupConfirmed", () => {
	const row = { sessionMode: "hybrid" as const, hybridParticipants: [{}], hybridSetupConfirmedAt: null }
	it("requires the flag when participants exist", () => {
		expect(() => assertHybridSetupConfirmed(row, undefined)).toThrow(/confirm/i)
		expect(assertHybridSetupConfirmed(row, true)).toBe(true)
	})
	it("passes when already confirmed or no participants", () => {
		expect(assertHybridSetupConfirmed({ ...row, hybridSetupConfirmedAt: new Date() }, undefined)).toBe(false)
		expect(assertHybridSetupConfirmed({ ...row, hybridParticipants: [] }, undefined)).toBe(false)
	})
})
```

- [ ] **Step 2: Run** — Expected: FAIL (not exported).

- [ ] **Step 3: Implement the guards** (append to `lib/hybrid-participants.ts`):

```ts
export function assertHybridParticipantsEditable(
	row: { sessionMode: string; status: string; hybridSetupLockedAt: Date | null },
	_viewer: "enp" | "client"
): void {
	if (row.sessionMode !== "hybrid") {
		throw new Error("Participants are only for hybrid notarizations.")
	}
	if (row.hybridSetupLockedAt || (row.status !== "pending" && row.status !== "quote_sent")) {
		throw new Error("Signing setup is locked because the quote has been paid.")
	}
}

export function assertHybridSetupConfirmed(
	row: { sessionMode: string; hybridParticipants: unknown[]; hybridSetupConfirmedAt: Date | null },
	confirmFlag: boolean | undefined
): boolean {
	if (row.sessionMode !== "hybrid" || row.hybridParticipants.length === 0) return false
	if (row.hybridSetupConfirmedAt) return false
	if (!confirmFlag) {
		throw new Error("Confirm your signing setup before accepting or paying the quote.")
	}
	return true
}
```

- [ ] **Step 4: Run guard tests** — Expected: PASS.

- [ ] **Step 5: Implement `saveHybridParticipants`** in the service:

```ts
  async saveHybridParticipants(
    ctx: QlegalSessionContext | null,
    input: SaveHybridParticipants
  ): Promise<DocumentReviewRequest> {
    if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
    const [row] = await db
      .select()
      .from(documentReviewRequests)
      .where(eq(documentReviewRequests.id, input.id))
      .limit(1)
    if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })

    const isClient = row.clientUserId === ctx.userId
    const isEnp =
      !isClient &&
      !!row.enpUserId &&
      (row.enpUserId === ctx.userId || (await secretaryCanActForEnp(ctx.userId, row.enpUserId)))
    if (!isClient && !isEnp) {
      throw new ORPCError("FORBIDDEN", { message: "You are not a party to this request" })
    }

    try {
      assertHybridParticipantsEditable(row, isEnp ? "enp" : "client")
    } catch (error) {
      throw new ORPCError("BAD_REQUEST", { message: (error as Error).message })
    }

    const partyRows = await db
      .select({ email: users.email })
      .from(users)
      .where(inArray(users.id, [row.clientUserId, ...(row.enpUserId ? [row.enpUserId] : [])]))
    const clientMode =
      input.clientAppearanceMode ??
      resolveClientAppearanceModeForSession({
        sessionMode: "hybrid",
        preferred: row.clientAppearanceMode,
      })!
    const nextClientMode = clientMode
    const participants = input.participants.map(p => ({ ...p, email: p.email.trim().toLowerCase() }))
    const error = validateHybridParticipants(
      participants,
      partyRows.map(r => r.email)
    )
    if (error) throw new ORPCError("BAD_REQUEST", { message: error })

    // Changing the client's own mode flips participants that nobody edited by hand.
    const modeChanged = nextClientMode !== row.clientAppearanceMode
    const finalParticipants = modeChanged
      ? syncParticipantsToClientMode(participants, nextClientMode)
      : participants

    const now = new Date()
    const changed = JSON.stringify(finalParticipants) !== JSON.stringify(row.hybridParticipants)
    await db
      .update(documentReviewRequests)
      .set({
        hybridParticipants: finalParticipants,
        clientAppearanceMode: nextClientMode,
        // Any change needs a fresh client confirmation; the client confirms in the same save.
        hybridSetupConfirmedAt: isClient && input.confirm ? now : changed || modeChanged ? null : row.hybridSetupConfirmedAt,
        updatedAt: now,
      })
      .where(eq(documentReviewRequests.id, row.id))

    if (row.status === "quote_sent") {
      await this.realignQuoteSlotsToParticipants(row.id, finalParticipants)
    }
    this.events.emitToUser(row.clientUserId, "document-review:updated", {
      reviewRequestId: row.id,
      status: row.status,
    })
    if (row.enpUserId && row.enpUserId !== row.clientUserId) {
      this.events.emitToUser(row.enpUserId, "document-review:updated", {
        reviewRequestId: row.id,
        status: row.status,
      })
    }
    return this.getOne(ctx, row.id)
  }
```

Add `realignQuoteSlotsToParticipants(reviewId, participants)`:

```ts
  private async realignQuoteSlotsToParticipants(
    reviewId: string,
    participants: HybridParticipant[]
  ): Promise<void> {
    const [review] = await db
      .select()
      .from(documentReviewRequests)
      .where(eq(documentReviewRequests.id, reviewId))
      .limit(1)
    if (!review) return
    const fallback = (review.quoteScheduledAt ?? new Date()).toISOString()
    const files = await db
      .select({
        fileObjectId: documentReviewRequestFiles.fileObjectId,
        slots: documentReviewRequestFiles.sessionSignerSlots,
      })
      .from(documentReviewRequestFiles)
      .where(eq(documentReviewRequestFiles.reviewRequestId, reviewId))
    for (const file of files) {
      const aligned = alignSlotsWithParticipants(file.slots ?? [], participants, fallback)
      await db
        .update(documentReviewRequestFiles)
        .set({
          sessionSignerSlots: aligned,
          sessionSignerRoles: aligned.map(s => s.role),
          expectedSessionSignerCount: aligned.length,
        })
        .where(
          and(
            eq(documentReviewRequestFiles.reviewRequestId, reviewId),
            eq(documentReviewRequestFiles.fileObjectId, file.fileObjectId)
          )
        )
    }
    const aligned = alignSlotsWithParticipants(review.sessionSignerSlots ?? [], participants, fallback)
    await db
      .update(documentReviewRequests)
      .set({
        sessionSignerSlots: aligned,
        sessionSignerRoles: aligned.map(s => s.role),
        expectedSessionSignerCount: aligned.length,
      })
      .where(eq(documentReviewRequests.id, reviewId))
  }
```

Check the column name `reviewRequestId` on `documentReviewRequestFiles` (used at `quicksign.service.ts:288`); add imports (`inArray`, `users`, `secretaryCanActForEnp` from `../secretary/lib/secretary-can-act-for-enp`, helpers from `@repo/contracts`).

- [ ] **Step 6: Align slots in `sendQuote`.** Where the per-line slots are computed from `item.sessionSignerSlots` (service ~lines 2005–2032 `lineSignerSlots`) and the quote-level `quoteSignerSlots` (~2091), wrap each result for hybrid reviews that have participants:

```ts
const alignedSlots = (slots: SessionSignerSlot[]) =>
  row.sessionMode === "hybrid" && (row.hybridParticipants?.length ?? 0) > 0
    ? alignSlotsWithParticipants(slots, row.hybridParticipants, fallbackScheduledAtIso)
    : slots
```

and use `alignedSlots(lineSignerSlots)` / `alignedSlots(quoteSignerSlots)` when persisting. Use the same fallback ISO string that existing code passes to `resolveLineSessionSignerSlots`. Also reject sending when `row.hybridSetupLockedAt` is set. After a successful `sendQuote`, clear `hybridSetupConfirmedAt` (the client must confirm the ENP's setup): add `hybridSetupConfirmedAt: null` to the status update `set({...})` that marks `quote_sent`.

- [ ] **Step 7: Gate `acceptQuote` and `ensureQuoteAppointment`.** At the top of `acceptQuote` after the ownership check (before `applyMarketplaceOfferForAccept`), and in the method that creates the staging payment appointment for "Pay now" (`ensureQuoteAppointment`, ~2182):

```ts
    let stampConfirmed = false
    try {
      stampConfirmed = assertHybridSetupConfirmed(row, input.confirmHybridSetup)
    } catch (error) {
      throw new ORPCError("BAD_REQUEST", { message: (error as Error).message })
    }
    if (stampConfirmed) {
      await db
        .update(documentReviewRequests)
        .set({ hybridSetupConfirmedAt: new Date() })
        .where(eq(documentReviewRequests.id, row.id))
    }
```

If `ensureQuoteAppointment` takes a different input type, add `confirmHybridSetup?: boolean` to it and to `AcceptDocumentReviewQuoteSchema` consumers (the contract for the `quote-appointment` route; grep its input schema and add the same optional field).

- [ ] **Step 8: Bind the route.** In the controller/router that maps contract methods to the service, add `saveHybridParticipants: ({ input }) => service.saveHybridParticipants(ctx, input)` using the same pattern as `acceptQuote`.

- [ ] **Step 9: Run** `pnpm --filter backend exec tsc --noEmit` and `pnpm --filter backend exec jest src/modules/v1/document-review-requests`. Expected: PASS (extend existing service specs only if they construct the review row type strictly; add the three new fields to their fixtures).

- [ ] **Step 10: Commit**

```bash
git add apps/backend/src/modules/v1/document-review-requests
git commit -m "feat(backend): save hybrid participants, align quote slots, require setup confirmation"
```

---

### Task 6: Lock at payment and deliver invites (REN email + Qchat)

**Files:**
- Modify: `apps/backend/src/modules/v1/document-review-requests/lib/finalize-document-review-quote-payment.ts` (+ `.spec.ts`)
- Modify: `apps/backend/src/modules/v1/sessions/hybrid-signer-setup.service.ts` (+ `hybrid-signer-setup.service.spec.ts`)
- Modify: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.ts` (`bootstrapQuicksignAfterQuoteFinalize`, line ~305)
- Modify: the module file that provides `DocumentReviewRequestsService` so it can inject `HybridSignerSetupService` (use `forwardRef` as `HybridSignerSetupService` itself does).

**Interfaces:**
- Produces: `HybridSignerSetupService.provisionFromReview(args: { reviewId: string; appointmentId: string }): Promise<void>`.
- Consumes: `SessionsService.prepareGuestInviteRoom`, `deliverGuestInvite`, `registerGuestAwaitingAppearance`; `MessagesService.sendDirectTextMessage` (Qchat).

- [ ] **Step 1: Failing spec for the lock** — in `finalize-document-review-quote-payment.spec.ts` add a case (mirror an existing hybrid case in that file, same mocks) asserting the `documentReviewRequests` update call's `set` payload includes `hybridSetupLockedAt: expect.any(Date)`. Run `pnpm --filter backend exec jest src/modules/v1/document-review-requests/lib/finalize-document-review-quote-payment.spec.ts` — Expected: FAIL.

- [ ] **Step 2: Implement the lock.** In the `db.update(documentReviewRequests).set({ status: "approved", ... })` call add `...(review.sessionMode === "hybrid" ? { hybridSetupLockedAt: now } : {})`. Run the spec — Expected: PASS.

- [ ] **Step 3: Failing spec for provisioning** in `hybrid-signer-setup.service.spec.ts` (follow the existing mocking pattern in that file for `db`, `SessionsService`, `QuicksignService`; add a `MessagesService` mock with `sendDirectTextMessage: jest.fn().mockResolvedValue(true)`). Cases:
  1. REN participant with an account: `deliverGuestInvite` called with `{ appearanceMode: "remote", sendEmail: true }` and `sendDirectTextMessage` called once with the meeting URL in `content`.
  2. IEN participant: `deliverGuestInvite` called with `{ appearanceMode: "in_person", sendEmail: false }`; `sendDirectTextMessage` not called.
  3. REN participant without an account: email sent, `sendDirectTextMessage` not called.
  4. Calling twice does not re-email an unchanged invite (existing invite with same role and mode is skipped).

- [ ] **Step 4: Implement `provisionFromReview`.** Inject `MessagesService` in the constructor with `@Inject(forwardRef(() => MessagesService)) private readonly messages: MessagesService`. Method:

```ts
	async provisionFromReview(args: { reviewId: string; appointmentId: string }): Promise<void> {
		const [review] = await db
			.select({
				participants: documentReviewRequests.hybridParticipants,
				sessionMode: documentReviewRequests.sessionMode,
			})
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, args.reviewId))
			.limit(1)
		if (!review || review.sessionMode !== "hybrid" || review.participants.length === 0) return

		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, args.appointmentId))
			.limit(1)
		if (!apt) return

		const room = await this.sessions.prepareGuestInviteRoom(apt.id)
		const existing = await this.loadInvites(room.id)
		const existingByEmail = new Map(existing.map(i => [i.inviteeEmail, i]))

		for (const participant of review.participants) {
			const email = participant.email.trim().toLowerCase()
			const prior = existingByEmail.get(email)
			if (
				prior &&
				(prior.intendedRole ?? "witness") === participant.role &&
				prior.appearanceMode === participant.appearanceMode
			) {
				continue
			}
			const isRen = participant.appearanceMode === "remote"
			try {
				const invite = await this.sessions.deliverGuestInvite(apt, room.id, apt.enpUserId, {
					recipientEmail: email,
					intendedRole: participant.role,
					appearanceMode: participant.appearanceMode,
					// IEN signing links are sent after the ENP plots signatures.
					sendEmail: isRen,
				})
				if (isRen) await this.sendMeetingLinkDm(apt, email, participant.role, invite.joinMeetingUrl)
			} catch (error) {
				// Payment already succeeded; log and let the ENP retry from the appointment page.
				if (!prior) await this.sessions.removeGuestInvite(room.id, email)
				const message = error instanceof Error ? error.message : String(error)
				this.log.error(`Hybrid participant invite failed for ${email}: ${message}`)
			}
		}
		await this.syncSignatureRequestAppearance(apt, room.id)
	}

	/** Qchat copy of the REN meeting link; skipped when the guest has no account. */
	private async sendMeetingLinkDm(
		apt: AppointmentRow,
		email: string,
		role: "principal" | "witness",
		joinMeetingUrl: string
	): Promise<void> {
		const [user] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt)))
			.limit(1)
		if (!user) return
		try {
			await this.messages.sendDirectTextMessage({
				senderUserId: apt.enpUserId,
				recipientUserId: user.id,
				content: [
					`You are invited as a ${role} (Hybrid - REN) for "${apt.title}".`,
					"Join the video meeting with this link:",
					joinMeetingUrl,
				].join("\n"),
			})
		} catch (error) {
			this.log.warn(
				`Hybrid REN meeting link DM failed appointment=${apt.id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}
```

Add imports: `documentReviewRequests` from `@repo/db/schema`, `isNull` from drizzle-orm, `MessagesService` from `../messages/messages.service`. Confirm `SessionsModule` already imports `MessagesModule` (it does, line 40 of `sessions.module.ts`) and that `MessagesModule` exports `MessagesService`.

- [ ] **Step 5: Call it at finalize.** In `DocumentReviewRequestsService.bootstrapQuicksignAfterQuoteFinalize` (line ~305), at the end add:

```ts
    await this.hybridSignerSetup.provisionFromReview({
      reviewId: args.reviewId,
      appointmentId: args.parentAppointmentId,
    })
```

Inject `HybridSignerSetupService` into `DocumentReviewRequestsService` with `@Inject(forwardRef(() => HybridSignerSetupService))`; register `HybridSignerSetupService` as an export of `SessionsModule` if it is not already, and import `SessionsModule` via `forwardRef` in the review module. Verify every finalize caller passes the `bootstrapQuicksignMeetings` hook: run `grep -rn "tryFinalizeDocumentReviewAfterQuotePayment" -A12 apps/backend/src | grep -c bootstrapQuicksignMeetings` and compare with the four call sites (`appointments.service.ts` x2, `wallet.service.ts`, `payment-tlpe-webhook.service.ts`). Any call site missing the hook must be given `bootstrapQuicksignMeetings: args => this.documentReviewRequests.bootstrapQuicksignAfterQuoteFinalize(args)`.

- [ ] **Step 6: Run** `pnpm --filter backend exec jest src/modules/v1/sessions src/modules/v1/document-review-requests` and `pnpm --filter backend exec tsc --noEmit`. Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/backend/src
git commit -m "feat(backend): lock hybrid setup at payment and send REN links by email and Qchat"
```

---

### Task 7: Stop post-payment guest invites and participant self-choice

**Files:**
- Modify: `apps/backend/src/modules/v1/sessions/hybrid-signer-setup.service.ts` (+ spec)
- Modify: the guest "choose IEN or REN" backend endpoint and web page. Locate with `grep -rn "chooseAppearance\|setGuestAppearance\|guest.*appearance" apps/backend/src/modules/v1/sessions apps/web/features/appointments -il`.

**Interfaces:**
- Consumes: `documentReviewRequests.hybridParticipants` (review-managed appointments).

- [ ] **Step 1: Failing spec.** In `hybrid-signer-setup.service.spec.ts` add: for an appointment that has a source review with `hybridParticipants.length > 0`, `saveSetup` with `guests.length > 0` rejects with `FORBIDDEN` / message containing "set on the quote"; with `guests: []` and a `clientAppearanceMode` still succeeds. Run — Expected: FAIL.

- [ ] **Step 2: Implement** in `saveSetup`, right after the existing `!isEnpViewer && input.guests.length > 0` check:

```ts
		if (input.guests.length > 0 && (await this.isReviewManaged(apt.id))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Participants are set on the quote and can no longer be changed.",
			})
		}
```

and

```ts
	/** True when the appointment came from a hybrid quote whose participants were set on the review. */
	private async isReviewManaged(appointmentId: string): Promise<boolean> {
		const [row] = await db
			.select({ id: documentReviewRequests.id })
			.from(documentReviewRequests)
			.where(
				and(
					or(
						eq(documentReviewRequests.approvedAppointmentId, appointmentId),
						eq(documentReviewRequests.quoteAppointmentId, appointmentId)
					),
					sql`jsonb_array_length(${documentReviewRequests.hybridParticipants}) > 0`
				)
			)
			.limit(1)
		return Boolean(row)
	}
```

Reviews with no participants (ENP-initiated uploads, older requests) keep the legacy ENP invite path.

- [ ] **Step 3: Run spec** — Expected: PASS.

- [ ] **Step 4: Remove participant self-choice.** From the grep in the Files list, find the guest-facing choice step (the `appearance` selection in the guest join / prejoin flow, e.g. `guest-meeting-prejoin-checks.tsx` and its backend mutation). Change it so that:
  - the guest sees their assigned mode as read-only text `Hybrid - REN` / `Hybrid - IEN` and no selector;
  - the backend mutation that lets a guest set their own `appearanceMode` rejects with `FORBIDDEN` ("Your notary and the client set how you appear.") when the appointment is review-managed (reuse `isReviewManaged`; expose it as a public method on `HybridSignerSetupService` if the mutation lives in `SessionsService`).
  Add a test beside the existing spec for that mutation asserting the rejection.

- [ ] **Step 5: Run** the touched backend specs and `pnpm --filter web exec vitest run features/appointments`. Expected: PASS (update fixtures/snapshots that rendered the selector).

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src apps/web/features/appointments
git commit -m "feat: participants no longer choose their own mode on review-managed hybrid bookings"
```

---

### Task 8: Participants editor component + upload form

**Files:**
- Create: `apps/web/features/document-review/components/hybrid-participants-editor.tsx`
- Test: `apps/web/features/document-review/components/hybrid-participants-editor.test.tsx`
- Modify: `apps/web/features/document-review/components/upload-mode-section.tsx` (hybrid block, where `clientAppearanceMode` is already rendered, line ~85–180) and the forms that own the state and send the create payload: `principal-upload-document-form.tsx`, `ren-review-request-form.tsx`, `guest-upload-document-form.tsx`, `landing-pending-upload-draft.ts` (draft persistence). Find the create call with `grep -rn "clientAppearanceMode" apps/web/features/document-review`.

**Interfaces:**
- Consumes: `HybridParticipant`, `newHybridParticipant`, `syncParticipantsToClientMode`, `HYBRID_MODE_LABEL`, `MAX_HYBRID_PARTICIPANTS` from `@repo/contracts`.
- Produces: `<HybridParticipantsEditor value onChange clientMode disabled />` where `value: HybridParticipant[]`, `onChange(next: HybridParticipant[])`, `clientMode: SignerAppearanceMode`, `disabled?: boolean`.

- [ ] **Step 1: Failing test**

```tsx
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { HybridParticipantsEditor } from "./hybrid-participants-editor"

describe("HybridParticipantsEditor", () => {
	it("adds a witness with the opposite mode of the client", () => {
		const onChange = vi.fn()
		render(<HybridParticipantsEditor value={[]} onChange={onChange} clientMode="in_person" />)
		fireEvent.click(screen.getByRole("button", { name: /add witness/i }))
		expect(onChange).toHaveBeenCalledWith([
			{ role: "witness", email: "", appearanceMode: "remote", modeEdited: false },
		])
	})

	it("marks a row edited when its mode is changed and shows Hybrid labels", () => {
		const onChange = vi.fn()
		render(
			<HybridParticipantsEditor
				value={[{ role: "witness", email: "a@x.com", appearanceMode: "remote", modeEdited: false }]}
				onChange={onChange}
				clientMode="in_person"
			/>
		)
		expect(screen.getByRole("option", { name: "Hybrid - IEN" })).toBeTruthy()
		fireEvent.change(screen.getByLabelText(/participant 1 mode/i), { target: { value: "in_person" } })
		expect(onChange).toHaveBeenCalledWith([
			{ role: "witness", email: "a@x.com", appearanceMode: "in_person", modeEdited: true },
		])
	})
})
```

(Match the repo's existing testing-library setup: check `document-signing-details-step.test.tsx` for imports.)

- [ ] **Step 2: Run** `pnpm --filter web exec vitest run features/document-review/components/hybrid-participants-editor.test.tsx` — Expected: FAIL.

- [ ] **Step 3: Implement**

```tsx
"use client"

import * as React from "react"

import {
	HYBRID_MODE_LABEL,
	MAX_HYBRID_PARTICIPANTS,
	newHybridParticipant,
	type HybridParticipant,
	type SignerAppearanceMode,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"

const MODES: SignerAppearanceMode[] = ["remote", "in_person"]

export function HybridParticipantsEditor({
	value,
	onChange,
	clientMode,
	disabled,
}: {
	value: HybridParticipant[]
	onChange: (next: HybridParticipant[]) => void
	clientMode: SignerAppearanceMode
	disabled?: boolean
}) {
	function update(index: number, patch: Partial<HybridParticipant>) {
		onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)))
	}
	function add(role: HybridParticipant["role"]) {
		onChange([...value, newHybridParticipant({ role, email: "", clientMode })])
	}
	const full = value.length >= MAX_HYBRID_PARTICIPANTS

	return (
		<div className="space-y-3">
			<p className="text-muted-foreground text-xs leading-relaxed">
				Add witnesses or other principals. Each defaults to the opposite of your choice; change it
				if needed. They cannot change it themselves.
			</p>
			<ul className="space-y-2">
				{value.map((row, index) => (
					<li key={index} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[6rem_1fr_12rem_auto]">
						<span className="self-center text-sm font-medium capitalize">{row.role}</span>
						<Input
							type="email"
							value={row.email}
							placeholder="participant@example.com"
							aria-label={`Participant ${index + 1} email`}
							disabled={disabled}
							onChange={e => update(index, { email: e.target.value })}
						/>
						<select
							aria-label={`Participant ${index + 1} mode`}
							className="border-input bg-background h-10 rounded-md border px-3 text-sm"
							value={row.appearanceMode}
							disabled={disabled}
							onChange={e =>
								update(index, {
									appearanceMode: e.target.value as SignerAppearanceMode,
									modeEdited: true,
								})
							}
						>
							{MODES.map(mode => (
								<option key={mode} value={mode}>
									{HYBRID_MODE_LABEL[mode]}
								</option>
							))}
						</select>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							disabled={disabled}
							onClick={() => onChange(value.filter((_, i) => i !== index))}
						>
							Remove
						</Button>
					</li>
				))}
			</ul>
			<div className="flex gap-2">
				<Button type="button" size="sm" variant="outline" disabled={disabled || full} onClick={() => add("witness")}>
					Add witness
				</Button>
				<Button type="button" size="sm" variant="outline" disabled={disabled || full} onClick={() => add("principal")}>
					Add principal
				</Button>
			</div>
		</div>
	)
}
```

- [ ] **Step 4: Run test** — Expected: PASS.

- [ ] **Step 5: Wire into the upload form.** In `upload-mode-section.tsx` add props `hybridParticipants: HybridParticipant[]` and `onHybridParticipantsChange(next)`; render `<HybridParticipantsEditor value=... onChange=... clientMode={clientAppearanceMode} />` below the client-mode selector when the mode is hybrid. In the owning form(s), hold `hybridParticipants` state, and where `onClientAppearanceModeChange` fires also call `setHybridParticipants(prev => syncParticipantsToClientMode(prev, nextMode))`. Add `hybridParticipants` to the create payload (only when `sessionMode === "hybrid"`, dropping rows with an empty email and blocking submit with a toast when an email is invalid). Persist it in `landing-pending-upload-draft.ts` next to `clientAppearanceMode`.

- [ ] **Step 6: Run** `pnpm --filter web exec vitest run features/document-review` and `pnpm --filter web exec tsc --noEmit`. Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/web/features/document-review
git commit -m "feat(web): hybrid participants editor on upload"
```

---

### Task 9: ENP review and client quote confirmation UI

**Files:**
- Modify: `apps/web/features/document-review/api/document-review.hooks.ts` (add `useSaveHybridParticipantsMutation`; extend accept/quote-appointment mutation inputs with `confirmHybridSetup`)
- Modify: `apps/web/features/document-review/components/enp-review-document-dialog.tsx` and/or `send-review-quote-dialog.tsx` (ENP side, before sending the quote)
- Modify: `apps/web/features/document-review/components/document-review-detail-page-content.tsx` (client, `quote_sent` section near line 649 "Pay now/Accept")
- Create: `apps/web/features/document-review/components/hybrid-setup-panel.tsx` + test

**Interfaces:**
- Produces: `<HybridSetupPanel request viewer="enp"|"client" />` — renders the participants editor (`HybridParticipantsEditor`) when editable, read-only badges otherwise; for the client also the confirm checkbox; exposes `onConfirmedChange(confirmed: boolean)`.
- Consumes: `request.hybridParticipants`, `request.hybridSetupConfirmedAt`, `request.hybridSetupLockedAt`, `request.clientAppearanceMode`, `useSaveHybridParticipantsMutation`.

- [ ] **Step 1: Add the hook** following the `acceptQuote` hook at `document-review.hooks.ts:205`:

```ts
export function useSaveHybridParticipantsMutation() {
	const qc = useQueryClient()
	return useMutation({
		mutationFn: (input: SaveHybridParticipants) =>
			(orpcClient as any).documentReviewRequest.saveHybridParticipants(input),
		onSuccess: (_data, input) => {
			void qc.invalidateQueries({ queryKey: documentReviewKeys.detail(input.id) })
		},
	})
}
```

(Use the real query-key helper names present in that file.)

- [ ] **Step 2: Failing test** for `hybrid-setup-panel.test.tsx`: (a) client view with `hybridSetupConfirmedAt: null` shows an unchecked checkbox labelled "I confirm the signing setup" and calls `onConfirmedChange(true)` when ticked; (b) when `hybridSetupLockedAt` is set, no editor, no checkbox, badges read `Hybrid - REN` / `Hybrid - IEN`; (c) ENP view lists participants with the editor and a Save button. Run — Expected: FAIL.

- [ ] **Step 3: Implement `HybridSetupPanel`.** Local draft state initialised from `request.hybridParticipants`; `Save setup` calls the mutation with `{ id, clientAppearanceMode, participants }`; the client's checkbox is rendered only when `viewer === "client"`, `request.status === "quote_sent"` and not locked; ticking it saves the draft with `confirm: true` first when the draft differs from the server copy, then calls `onConfirmedChange(true)`. Unticking or editing any row calls `onConfirmedChange(false)`. Locked view maps each participant to a `Badge` with `HYBRID_MODE_LABEL[p.appearanceMode]`.

- [ ] **Step 4: Run test** — Expected: PASS.

- [ ] **Step 5: ENP side.** In the dialog the ENP uses to review before sending the quote, render `<HybridSetupPanel viewer="enp" request={request} />` when `request.sessionMode === "hybrid"`, above the signer-roles section. Disable the Send quote button while any participant row has an empty email; the signer roles in the quote form must be derived from `request.hybridParticipants` (seed with `alignSlotsWithParticipants` so the seats match what the server will enforce).

- [ ] **Step 6: Client side.** In `document-review-detail-page-content.tsx` render the panel above the Pay/Accept actions for `isHybrid && request.status === "quote_sent"`. Keep local `setupConfirmed` state (initial `Boolean(request.hybridSetupConfirmedAt)`); disable Accept/Pay while hybrid participants exist and `!setupConfirmed`; pass `confirmHybridSetup: true` into the accept / quote-appointment mutation call. Do the same in `booking-quote-review-dialog.tsx` and `booking-quote-payment-content.tsx` if they surface Accept/Pay for review quotes.

- [ ] **Step 7: Run** `pnpm --filter web exec vitest run features/document-review features/appointments` and `pnpm --filter web exec tsc --noEmit`. Expected: PASS; update `document-review-detail-page-content.test.tsx` fixtures with the three new request fields.

- [ ] **Step 8: Commit**

```bash
git add apps/web/features
git commit -m "feat(web): ENP review and client confirmation of hybrid signing setup"
```

---

### Task 10: Post-payment card read-only + labels

**Files:**
- Modify: `apps/web/features/appointments/components/hybrid-signer-setup-card.tsx` (+ `hybrid-signer-setup-card.test.tsx`)
- Modify: `apps/web/features/appointments/lib/labels.ts` and any badge text using `Hybrid - IEN`/`Hybrid - REN` to use `HYBRID_MODE_LABEL`.

**Interfaces:**
- Consumes: `HYBRID_MODE_LABEL`; setup `slots`.

- [ ] **Step 1: Failing test.** In the card test add: for a setup whose guests came from the review (add `reviewManaged: boolean` to `HybridSignerSetupSchema` in `sessions.schema.ts`, default `false`, set in `shapeSetup` via `isReviewManaged`), the ENP view renders no email inputs and no `Set IEN or REN` selects for guests, but still shows the guest rows with `Hybrid - REN` / `Hybrid - IEN` badges. The client's own mode select remains while `editable`. Run — Expected: FAIL.

- [ ] **Step 2: Implement.** In the card: when `setup.reviewManaged`, render guest rows as read-only (no `Input`, no `AppearanceSelect`), keep the booking-client row's `AppearanceSelect` for the client viewer, and change the header copy to `Participants were set on the quote and are locked after payment. Your own mode can change until the notary finishes plotting.` In `guestStatus` replace hard-coded strings with `HYBRID_MODE_LABEL`. Exclude guest rows from the `save()` payload when `reviewManaged` (send `guests: []`).

- [ ] **Step 3: Backend field.** In `hybrid-signer-setup.service.ts` `shapeSetup`, add `reviewManaged: await this.isReviewManaged(apt.id)` to the returned object and `reviewManaged: z.boolean().default(false)` to `HybridSignerSetupSchema`.

- [ ] **Step 4: Run** `pnpm --filter web exec vitest run features/appointments/components/hybrid-signer-setup-card.test.tsx`, `pnpm --filter backend exec jest src/modules/v1/sessions`, and typechecks for both apps. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps packages
git commit -m "feat: read-only participants after payment with Hybrid - REN/IEN labels"
```

---

### Task 11: End-to-end verification

**Files:** none (verification only).

- [ ] **Step 1:** Run all suites: `pnpm --filter @repo/contracts exec vitest run`, `pnpm --filter backend exec jest`, `pnpm --filter web exec vitest run`, and `pnpm -r exec tsc --noEmit`. Expected: all PASS.
- [ ] **Step 2:** Run the app (`/run` skill or the repo dev command) with a hybrid client + ENP and walk through:
  1. Client uploads hybrid, picks client mode IEN; adds a witness. The witness row defaults to `Hybrid - REN`. Switching the client to REN flips the witness to `Hybrid - IEN`; hand-editing the witness then switching the client does not flip it.
  2. ENP reviews: participants visible with `Hybrid - REN`/`Hybrid - IEN`; add/remove one; send quote.
  3. Client opens quote: Pay is disabled until the confirm checkbox is ticked; editing a row unticks it; after ticking, pay.
  4. After payment: participants read-only; REN participant receives the meeting email and a Qchat DM (account holder) or email only (no account); IEN participant receives nothing until the ENP plots, then email plus Qchat.
  5. Calling `saveHybridParticipants` after payment returns `BAD_REQUEST` (locked).
- [ ] **Step 3:** Report results honestly, including anything not verified (for example email delivery in a dev environment).

---

## Self-Review

- **Spec coverage:** upload participants and default-opposite (Tasks 1, 4, 8); ENP review and edits (Tasks 5, 9); client edit plus checkbox (Tasks 5, 9); lock at payment (Tasks 5, 6); REN email plus Qchat on payment (Task 6); IEN after plot, same as normal IEN (existing `sendHybridPlotCompleteLinks`, unchanged, noted in Architecture); no participant self-choice (Task 7); `Hybrid - REN/IEN` labels (Tasks 1, 8, 9, 10); Qchat skipped without account (Task 6); client's own mode editable until plotting (Task 10 and existing `saveSetup`).
- **Spec deviation to flag:** the spec said the quote "re-prices" with seat count; the code has no per-seat fee, so this plan re-aligns signer slots only (recorded in Global Constraints).
- **Type consistency:** `HybridParticipant`, `alignSlotsWithParticipants`, `syncParticipantsToClientMode`, `HYBRID_MODE_LABEL`, `SaveHybridParticipants`, `provisionFromReview`, `isReviewManaged`, `reviewManaged` are named identically across tasks.
- **Known execution-time lookups** (identifiers that must be read from the code, not guessed): the router/controller binding file for document-review contracts, the query-key helper names in `document-review.hooks.ts`, the guest self-choice mutation (Task 7 grep), and the exact variables for fallback ISO and client/ENP email in `create`/`sendQuote`. Each task names the grep or line anchor to find them.
