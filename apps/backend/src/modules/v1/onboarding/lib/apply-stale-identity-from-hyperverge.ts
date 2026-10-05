import { eq } from "drizzle-orm"

import { clientProfiles, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { manualReviewDecision, mapHypervergeStatusToDbStatus } from "../hyperverge-status-mapping"
import {
	identityProfileSetFromUpdate,
	resolveHypervergeIdentityProfileUpdate,
} from "./resolve-hyperverge-identity-profile-update"

export async function applyStaleIdentityFromHypervergeOutcome(input: {
	userId: string
	txnId: string
	hyperStatus: string
	workflowKind: string | null | undefined
	webhookReceivedAt: Date | null
	sdkCallbackAt: Date | null
	txnCreatedAt?: Date | null
	now?: Date
}): Promise<boolean> {
	if (input.workflowKind === "liveness" || input.workflowKind === "faceauth") return false

	const now = input.now ?? new Date()
	const [enp] = await db
		.select()
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, input.userId))
		.limit(1)
	const [client] = await db
		.select()
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, input.userId))
		.limit(1)
	const profile = enp ?? client
	if (!profile) return false
	// Replays never lift a duplicate block; only a fresh KYC attempt can.
	if (profile.identityReviewReason === "dedupe_match") return false
	// Dedupe already promoted this attempt; a replay must not send it back to pending.
	if (
		profile.identityStatus === "verified" &&
		profile.latestHypervergeTxnId === input.txnId &&
		mapHypervergeStatusToDbStatus(input.hyperStatus) === "success"
	) {
		return false
	}

	const profileUpdate = resolveHypervergeIdentityProfileUpdate(input.hyperStatus, profile, {
		workflowKind: input.workflowKind,
		webhookReceivedAt: input.webhookReceivedAt,
		sdkCallbackAt: input.sdkCallbackAt,
		now,
		successPendingDedupe: true,
		reviewerApproved: manualReviewDecision(input.hyperStatus) === "approved",
		txnCreatedAt: input.txnCreatedAt,
	})
	if (!profileUpdate.apply) return false
	if (profile.identityStatus === profileUpdate.identityStatus) return false

	const patch = {
		...identityProfileSetFromUpdate(profileUpdate, now),
		latestHypervergeTxnId: input.txnId,
	}

	if (enp) {
		await db.update(enpProfiles).set(patch).where(eq(enpProfiles.userId, input.userId))
		return true
	}

	await db.update(clientProfiles).set(patch).where(eq(clientProfiles.userId, input.userId))
	return true
}
