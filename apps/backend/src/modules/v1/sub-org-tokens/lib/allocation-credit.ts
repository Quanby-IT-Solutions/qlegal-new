/** Idempotent credit decision for wholesale sub-org token allocations. */
export function shouldCreditSubOrgTokenAllocation(input: {
	purpose: string
	status: string
	tokensToCredit: number
	existingLedgerForIntent: boolean
}): { credit: boolean; reason: string } {
	if (input.purpose !== "sub_org_token_allocation") {
		return { credit: false, reason: "wrong_purpose" }
	}
	if (input.status !== "succeeded") {
		return { credit: false, reason: "not_succeeded" }
	}
	if (input.tokensToCredit <= 0) {
		return { credit: false, reason: "zero_tokens" }
	}
	if (input.existingLedgerForIntent) {
		return { credit: false, reason: "already_credited" }
	}
	return { credit: true, reason: "ok" }
}
