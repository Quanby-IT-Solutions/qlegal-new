/**
 * Pre-signed / mixed IEN documents: only parties still tagged to sign must attest.
 * Uploaded pre_signed viewers (and QS guests marked signed at save) are omitted.
 */
export function partyRequiresIenAttestation(args: {
	reviewStatus: "to_sign" | "pre_signed" | null
	hasQsRow: boolean
	qsSignedAt: Date | string | null | undefined
	msrStatus: string | null
}): boolean {
	if (args.reviewStatus === "to_sign") return true
	if (args.reviewStatus === "pre_signed") return false
	if (args.hasQsRow) return args.qsSignedAt === null || args.qsSignedAt === undefined
	return args.msrStatus !== "signed"
}

export function reviewSigningStatusForEmail(args: {
	email: string | null
	isBookingClient: boolean
	reviewParties: Array<{
		email?: string | null
		partyIndex?: number | null
		signingStatus?: string | null
	}>
}): "to_sign" | "pre_signed" | null {
	const parties = args.reviewParties
	if (!parties.length) return null
	if (args.isBookingClient) {
		const party0 = parties.find((party, index) =>
			typeof party.partyIndex === "number" ? party.partyIndex === 0 : index === 0
		)
		if (party0?.signingStatus === "to_sign" || party0?.signingStatus === "pre_signed") {
			return party0.signingStatus
		}
	}
	const email = args.email?.trim().toLowerCase()
	if (!email) return null
	for (const party of parties) {
		if (party.email?.trim().toLowerCase() !== email) continue
		if (party.signingStatus === "to_sign" || party.signingStatus === "pre_signed") {
			return party.signingStatus
		}
	}
	return null
}
