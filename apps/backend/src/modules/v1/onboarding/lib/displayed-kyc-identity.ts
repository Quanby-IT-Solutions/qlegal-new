import { eq } from "drizzle-orm"

import { clientProfiles, enpProfiles, hypervergeTransactions, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { effectiveAppRole } from "@/modules/v1/auth-profile/lib/effective-app-role"

import { isHypervergeTxnPermanentlySkipped } from "./hyperverge-txn-not-found"

type PlatformRole = (typeof users.$inferSelect)["platformRole"]
type EnpRow = typeof enpProfiles.$inferSelect
type ClientRow = typeof clientProfiles.$inferSelect

export type DisplayedKycKind = "enp" | "client"

export type DisplayedKycTarget = { kind: "enp"; row: EnpRow } | { kind: "client"; row: ClientRow }

/** Returned when a new attempt is blocked because HyperVerge is still deciding. */
export const KYC_AWAITING_REVIEW_MESSAGE =
	"Your identity verification is being reviewed. You can start a new verification once the review is complete."

/**
 * Returned when a new attempt is blocked because this identity is already registered
 * to another account. The web matches this string and shows the existing notice.
 */
export const KYC_DUPLICATE_IDENTITY_MESSAGE = "Identity already registered"

type IdentityExecutor = Pick<typeof db, "select" | "update">

export type KycIdentityPatch = Partial<{
	identityStatus: "unverified" | "pending" | "verified" | "failed"
	identityVerifiedAt: Date | null
	identityLastExpiredAt: Date | null
	identityReverifyReason: "flow_upgrade" | null
	identityReviewReason: "dedupe_match" | null
	identityReviewMatchedUid: string | null
	latestHypervergeTxnId: string | null
	hypervergeDedupeEnrolledAt: Date | null
	hypervergeDedupeUid: string | null
	retakeCount: number
	governmentIdValidUntil: Date | null
	governmentIdType: string | null
	governmentIdExpiryKind: "dated" | "none" | "unknown"
	governmentIdExpiryNoticeDismissals: string[]
	governmentIdExpiryNoticeSnoozeUntil: Date | null
	updatedAt: Date
}>

/**
 * Same identity row `/profile/me` shows. ENP only when the effective role is `enp`;
 * otherwise the client row. A lone ENP row is the only place a write can land.
 */
export function selectDisplayedKycIdentity(
	platformRole: PlatformRole,
	enp: EnpRow | undefined,
	client: ClientRow | undefined
): DisplayedKycTarget | null {
	if (enp && client) {
		const role = effectiveAppRole(platformRole, enp, client)
		if (role === "enp") return { kind: "enp", row: enp }
		return { kind: "client", row: client }
	}
	if (enp) return { kind: "enp", row: enp }
	if (client) return { kind: "client", row: client }
	return null
}

export function isKycAwaitingHypervergeDecision(
	txn:
		| {
				status: string
				rawResponseJson: unknown
		  }
		| null
		| undefined
): boolean {
	if (!txn || (txn.status !== "needs_review" && txn.status !== "success")) return false
	return !isHypervergeTxnPermanentlySkipped(txn.rawResponseJson)
}

async function loadPlatformRole(userId: string, executor: IdentityExecutor): Promise<PlatformRole> {
	const [row] = await executor
		.select({ platformRole: users.platformRole })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	return row?.platformRole ?? "none"
}

/** Pick the displayed row. Loads platform role only when both profiles exist. */
export async function resolveDisplayedKycTarget(
	userId: string,
	enp: EnpRow | undefined,
	client: ClientRow | undefined,
	executor: IdentityExecutor = db
): Promise<DisplayedKycTarget | null> {
	if (!enp && !client) return null
	const platformRole = enp && client ? await loadPlatformRole(userId, executor) : "none"
	return selectDisplayedKycIdentity(platformRole, enp, client)
}

export async function loadKycProfilePair(
	userId: string,
	executor: IdentityExecutor = db
): Promise<{
	enp: EnpRow | undefined
	client: ClientRow | undefined
	target: DisplayedKycTarget | null
}> {
	const [enp] = await executor
		.select()
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	const [client] = await executor
		.select()
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)
	const target = await resolveDisplayedKycTarget(userId, enp, client, executor)
	return { enp, client, target }
}

export async function persistKycIdentityPatch(
	kind: DisplayedKycKind,
	userId: string,
	patch: KycIdentityPatch,
	executor: IdentityExecutor = db
): Promise<void> {
	if (kind === "enp") {
		await executor.update(enpProfiles).set(patch).where(eq(enpProfiles.userId, userId))
		return
	}
	await executor.update(clientProfiles).set(patch).where(eq(clientProfiles.userId, userId))
}

type KycSiblingRow = {
	latestHypervergeTxnId: string | null
	identityStatus?: "unverified" | "pending" | "verified" | "failed"
}

/**
 * Write the decision to the displayed row. If the other row still points at this transaction,
 * keep it on the same decision so a later role change does not revive the review.
 *
 * When ENP verification succeeds and the sibling client row is not yet verified, mirror the
 * verified identity onto the client so ENPs who later book/join as principal are not blocked.
 */
export async function persistDisplayedKycIdentity(
	target: DisplayedKycTarget,
	userId: string,
	txnId: string,
	patch: KycIdentityPatch,
	sibling: KycSiblingRow | undefined,
	executor: IdentityExecutor = db
): Promise<void> {
	await persistKycIdentityPatch(target.kind, userId, patch, executor)
	if (!sibling || !("identityStatus" in patch)) return

	const sameTxnMirror = sibling.latestHypervergeTxnId === txnId
	const enpVerifiedOntoUnverifiedClient =
		target.kind === "enp" &&
		patch.identityStatus === "verified" &&
		sibling.identityStatus !== "verified"

	if (!sameTxnMirror && !enpVerifiedOntoUnverifiedClient) return

	const mirror: KycIdentityPatch = { ...patch }
	delete mirror.retakeCount
	const siblingKind: DisplayedKycKind = target.kind === "enp" ? "client" : "enp"
	await persistKycIdentityPatch(siblingKind, userId, mirror, executor)
}

/**
 * A review saved on the other profile (ENP while the screen still shows the client) is copied
 * onto the displayed row. A brand-new ENP `pending` default with no transaction is not a review.
 */
export async function healDisplayedIdentityFromSiblingReview(input: {
	userId: string
	platformRole: PlatformRole
	enp: EnpRow | undefined
	client: ClientRow | undefined
}): Promise<{
	enp: EnpRow | undefined
	client: ClientRow | undefined
	displayed: EnpRow | ClientRow | undefined
}> {
	const unchanged = {
		enp: input.enp,
		client: input.client,
		displayed: selectDisplayedKycIdentity(input.platformRole, input.enp, input.client)?.row,
	}
	if (!input.enp || !input.client) return unchanged

	const target = selectDisplayedKycIdentity(input.platformRole, input.enp, input.client)
	if (!target) return unchanged
	if (target.row.identityStatus !== "unverified" && target.row.identityStatus !== "failed") {
		return unchanged
	}

	const sibling = target.kind === "client" ? input.enp : input.client
	if (sibling.identityStatus !== "pending" || !sibling.latestHypervergeTxnId) return unchanged

	const [txn] = await db
		.select({
			status: hypervergeTransactions.status,
			rawResponseJson: hypervergeTransactions.rawResponseJson,
		})
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.id, sibling.latestHypervergeTxnId))
		.limit(1)
	if (!isKycAwaitingHypervergeDecision(txn)) return unchanged

	const now = new Date()
	const patch: KycIdentityPatch = {
		identityStatus: "pending",
		latestHypervergeTxnId: sibling.latestHypervergeTxnId,
		identityVerifiedAt: sibling.identityVerifiedAt,
		identityReviewReason: sibling.identityReviewReason,
		identityReviewMatchedUid: sibling.identityReviewMatchedUid,
		updatedAt: now,
	}
	await persistKycIdentityPatch(target.kind, input.userId, patch)
	if (target.kind === "client") {
		const next = { ...target.row, ...patch }
		return { enp: input.enp, client: next, displayed: next }
	}
	const next = { ...target.row, ...patch }
	return { enp: next, client: input.client, displayed: next }
}
