import { manualReviewDecision, mapHypervergeStatusToDbStatus } from "../hyperverge-status-mapping"
import { loadKycProfilePair, persistDisplayedKycIdentity } from "./displayed-kyc-identity"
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
	const { enp, client, target } = await loadKycProfilePair(input.userId)
	const profile = target?.row
	if (!profile || !target) return false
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
		governmentIdAudience: target.kind,
	})
	if (!profileUpdate.apply) return false
	if (profile.identityStatus === profileUpdate.identityStatus) return false

	await persistDisplayedKycIdentity(
		target,
		input.userId,
		input.txnId,
		{
			...identityProfileSetFromUpdate(profileUpdate, now),
			latestHypervergeTxnId: input.txnId,
		},
		target.kind === "enp" ? client : enp
	)
	return true
}
