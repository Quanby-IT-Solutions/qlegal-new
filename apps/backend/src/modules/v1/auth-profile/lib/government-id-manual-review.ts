import { ORPCError } from "@orpc/server"
import { and, eq, inArray, isNull, or } from "drizzle-orm"

import { clientProfiles, enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { releaseClearedGovernmentIdIntakeHolds } from "./government-id-intake-hold"
import { isPendingDatelessGovernmentIdCase } from "./government-id-review-case"

/**
 * Provisional manual-review queue for government IDs with no expiry date.
 *
 * Open until product confirms them:
 * - Reviewer role. This queue is reachable by `admin` and `super_admin` because those
 *   roles already review KYC. Notary Admin was not chosen.
 * - Queue location. The list lives at `/admin/government-id-reviews`, next to KYC.
 * - States. The stored states are `pending`, `approved`, and `rejected` only.
 *   A null status on a verified dateless ID is treated as pending.
 */
export type GovernmentIdReviewCase = {
	userId: string
	profileKind: "client" | "enp"
	name: string
	email: string
	governmentIdType: string | null
	governmentIdExpiryKind: "dated" | "none" | "unknown"
	latestHypervergeTxnId: string | null
	reviewStatus: "pending" | "approved" | "rejected" | null
}

const datelessPending = {
	client: and(
		isNull(clientProfiles.governmentIdValidUntil),
		eq(clientProfiles.identityStatus, "verified"),
		inArray(clientProfiles.governmentIdExpiryKind, ["none", "unknown"]),
		or(
			eq(clientProfiles.governmentIdReviewStatus, "pending"),
			isNull(clientProfiles.governmentIdReviewStatus)
		)
	),
	enp: and(
		isNull(enpProfiles.governmentIdValidUntil),
		eq(enpProfiles.identityStatus, "verified"),
		inArray(enpProfiles.governmentIdExpiryKind, ["none", "unknown"]),
		or(
			eq(enpProfiles.governmentIdReviewStatus, "pending"),
			isNull(enpProfiles.governmentIdReviewStatus)
		)
	),
}

export async function listPendingGovernmentIdReviews(): Promise<GovernmentIdReviewCase[]> {
	const [clients, enps] = await Promise.all([
		db
			.select({
				userId: clientProfiles.userId,
				name: users.name,
				email: users.email,
				governmentIdType: clientProfiles.governmentIdType,
				governmentIdExpiryKind: clientProfiles.governmentIdExpiryKind,
				latestHypervergeTxnId: clientProfiles.latestHypervergeTxnId,
				reviewStatus: clientProfiles.governmentIdReviewStatus,
			})
			.from(clientProfiles)
			.innerJoin(users, eq(users.id, clientProfiles.userId))
			.where(datelessPending.client),
		db
			.select({
				userId: enpProfiles.userId,
				name: users.name,
				email: users.email,
				governmentIdType: enpProfiles.governmentIdType,
				governmentIdExpiryKind: enpProfiles.governmentIdExpiryKind,
				latestHypervergeTxnId: enpProfiles.latestHypervergeTxnId,
				reviewStatus: enpProfiles.governmentIdReviewStatus,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(datelessPending.enp),
	])

	return [
		...clients.map(row => ({ ...row, profileKind: "client" as const, name: row.name ?? "" })),
		...enps.map(row => ({ ...row, profileKind: "enp" as const, name: row.name ?? "" })),
	]
}

export async function decideGovernmentIdReview(input: {
	userId: string
	profileKind: "client" | "enp"
	decision: "approved" | "rejected"
	note: string
	reviewerUserId: string
}): Promise<void> {
	const note = input.note.trim()
	const table = input.profileKind === "client" ? clientProfiles : enpProfiles
	const [existing] = await db
		.select({
			governmentIdValidUntil: table.governmentIdValidUntil,
			identityStatus: table.identityStatus,
			governmentIdExpiryKind: table.governmentIdExpiryKind,
			governmentIdReviewStatus: table.governmentIdReviewStatus,
		})
		.from(table)
		.where(eq(table.userId, input.userId))
		.limit(1)
	if (!existing) {
		throw new ORPCError("NOT_FOUND", { message: "Profile not found" })
	}
	if (!isPendingDatelessGovernmentIdCase(existing)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Only a pending government ID with no expiry date can be reviewed.",
		})
	}
	if (input.decision === "approved" && note.length === 0) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Record why a government ID with no expiry date was accepted.",
		})
	}
	const now = new Date()
	const reviewPatch = {
		governmentIdReviewStatus: input.decision,
		governmentIdReviewNote: note || null,
		governmentIdReviewedAt: now,
		governmentIdReviewedByUserId: input.reviewerUserId,
		updatedAt: now,
	}
	const identityPatch =
		input.decision === "rejected"
			? {
					identityStatus: "unverified" as const,
					identityVerifiedAt: null,
					identityLastExpiredAt: now,
					identityReverifyReason: null,
				}
			: {}

	if (input.profileKind === "client") {
		const [updated] = await db
			.update(clientProfiles)
			.set({ ...reviewPatch, ...identityPatch })
			.where(eq(clientProfiles.userId, input.userId))
			.returning({ userId: clientProfiles.userId })
		if (!updated) throw new ORPCError("NOT_FOUND", { message: "Client profile not found" })
	} else {
		const [updated] = await db
			.update(enpProfiles)
			.set({ ...reviewPatch, ...identityPatch })
			.where(eq(enpProfiles.userId, input.userId))
			.returning({ userId: enpProfiles.userId })
		if (!updated) throw new ORPCError("NOT_FOUND", { message: "ENP profile not found" })
	}

	await releaseClearedGovernmentIdIntakeHolds(now)
}
