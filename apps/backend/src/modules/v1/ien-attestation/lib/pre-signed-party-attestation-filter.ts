/**
 * Pre-signed / mixed IEN (same rule as mixed pre_signed REN): every party kept on
 * the document must attest, including uploaded pre_signed viewers. Viewers do not
 * sign the instrument (DocOnChain Viewer) but still attest and later sign the ENB.
 * Unchecked / omitted parties never reach this helper.
 */
export function partyRequiresIenAttestation(args: {
	reviewStatus: "to_sign" | "pre_signed" | null
	hasQsRow: boolean
	qsSignedAt: Date | string | null | undefined
	msrStatus: string | null
	confirmedToSign?: boolean | null
}): boolean {
	if (args.reviewStatus === "to_sign" || args.reviewStatus === "pre_signed") return true
	if (args.confirmedToSign === true) return true
	if (args.hasQsRow) return true
	return args.msrStatus !== "signed"
}

/**
 * Whether this party must still apply a live DocOnChain signature on a pre_signed
 * (including mixed) document. Viewers / saved presigned parties return false.
 * Do not reuse {@link partyRequiresIenAttestation} for this — attestation is required
 * of viewers, live signing is not.
 */
export function partyRequiresLiveSignatureOnPreSignedDocument(args: {
	reviewStatus: "to_sign" | "pre_signed" | null
	hasQsRow: boolean
	qsSignedAt: Date | string | null | undefined
	msrStatus: string | null
	confirmedToSign?: boolean | null
}): boolean {
	if (args.confirmedToSign === true) return true
	if (args.confirmedToSign === false) return false
	if (args.reviewStatus === "to_sign") return true
	if (args.reviewStatus === "pre_signed") return false
	if (args.hasQsRow) return args.qsSignedAt === null || args.qsSignedAt === undefined
	return args.msrStatus !== "signed"
}

/** After Add Signers is saved, live signers sit before the ENP in MSR order. */
export function confirmedToSignForAttestation(args: {
	signersConfirmed: boolean
	signingOrder?: number | null
	enpSigningOrder?: number | null
	qsSignedAt?: Date | string | null
}): boolean | null {
	if (!args.signersConfirmed) return null
	if (args.qsSignedAt !== null && args.qsSignedAt !== undefined) return false
	if (typeof args.enpSigningOrder === "number" && typeof args.signingOrder === "number") {
		return args.signingOrder < args.enpSigningOrder
	}
	return true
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
