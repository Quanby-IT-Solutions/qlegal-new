import { isKycClientReasonCode, type KycClientReasonCode } from "@repo/contracts"

export function identityPendingKind(
	apiIdentityStatus: string,
	txnStatus: string | null | undefined
): "manual_review" | "processing" | null {
	if (apiIdentityStatus !== "pending") return null
	return txnStatus === "needs_review" ? "manual_review" : "processing"
}

/** Duplicate stays duplicate even for rows saved before the reason column existed. */
export function identityDeclineReasonForProfile(input: {
	apiIdentityStatus: string
	stored: string | null | undefined
	identityReviewReason: string | null | undefined
}): KycClientReasonCode | null {
	if (input.identityReviewReason === "dedupe_match" && input.apiIdentityStatus !== "verified") {
		return "duplicate_account"
	}
	if (input.apiIdentityStatus !== "rejected") return null
	return isKycClientReasonCode(input.stored) ? input.stored : null
}
