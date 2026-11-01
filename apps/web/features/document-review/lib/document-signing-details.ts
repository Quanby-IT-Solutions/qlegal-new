import {
	partySigningStatusApplies,
	signingPartyDisplayName,
	signingPartyLegalNameError,
	storedSigningPartyRole,
	witnessPartyEmailErrors,
	type DocumentSigningDetails,
	type DocumentSigningPartyDetail,
	type PartySigningStatus,
	type SigningMode,
	type SigningPartyRole,
} from "@repo/contracts"

export type SigningDetailsValidation = { valid: boolean; errors: string[] }

export function createEmptyParty(index: number): DocumentSigningPartyDetail {
	return {
		partyIndex: index,
		name: "",
		role: index === 0 ? undefined : "witness",
		email: null,
		signingStatus: null,
		signedAt: null,
		signedLocation: null,
	}
}

export type UploadPartyStructure = DocumentSigningDetails["partyStructure"]

/**
 * Fresh signing details for one uploaded document. The party structure comes from
 * the document-details step (single or multiple parties); multiple starts with the
 * principal plus one empty party so the uploader can add the rest.
 */
export function createDefaultSigningDetails(
	principalName = "",
	partyStructure: UploadPartyStructure = "individual"
): DocumentSigningDetails {
	const principal = { ...createEmptyParty(0), name: principalName.trim() }
	return {
		mode: "live",
		partyStructure,
		principalCapacity: "individual",
		parties: partyStructure === "multiple" ? [principal, createEmptyParty(1)] : [principal],
	}
}

export function normalizeSigningDetails(value: DocumentSigningDetails): DocumentSigningDetails {
	const applies = partySigningStatusApplies(value)
	const parties = value.parties.map((party, index) => {
		const name = index === 0 ? party.name.trim() : signingPartyDisplayName(party)
		const role: SigningPartyRole | undefined =
			index === 0 ? undefined : storedSigningPartyRole(party.role)
		const signingStatus: PartySigningStatus | null =
			applies && (party.signingStatus === "pre_signed" || party.signingStatus === "to_sign")
				? party.signingStatus
				: null
		const signsDuringSession = applies && signingStatus === "to_sign"
		return {
			...party,
			partyIndex: index,
			name,
			role,
			email: index === 0 ? null : party.email?.trim().toLowerCase() || null,
			signingStatus,
			signedAt: signsDuringSession ? null : party.signedAt?.trim() || null,
			signedLocation: signsDuringSession ? null : party.signedLocation?.trim() || null,
		}
	})
	const normalizedParties = value.partyStructure === "individual" ? parties.slice(0, 1) : parties
	return {
		...value,
		parties: normalizedParties.length ? normalizedParties : [createEmptyParty(0)],
	}
}

export function switchSigningMode(
	value: DocumentSigningDetails,
	mode: SigningMode
): DocumentSigningDetails {
	const normalized = normalizeSigningDetails(value)
	if (mode === "pre_signed") return { ...normalized, mode }
	return {
		...normalized,
		mode,
		parties: normalized.parties.map(party => ({
			...party,
			signingStatus: null,
			signedAt: null,
			signedLocation: null,
		})),
	}
}

export function validateSigningDetails(
	value: DocumentSigningDetails,
	options?: { clientEmail?: string | null; requireWitnessEmail?: boolean }
): SigningDetailsValidation {
	const normalized = normalizeSigningDetails(value)
	const errors: string[] = []
	if (normalized.parties.length === 0) errors.push("Add at least one signing party.")
	const applies = partySigningStatusApplies(normalized)
	normalized.parties.forEach((party, index) => {
		if (index > 0) {
			const legalName = signingPartyLegalNameError(party)
			if (legalName) errors.push(`Party ${index + 1}: ${legalName}`)
		} else if (!party.name) {
			errors.push(`Party ${index + 1}: enter the party name.`)
		}
		if (applies && party.signingStatus !== "pre_signed" && party.signingStatus !== "to_sign") {
			errors.push(
				`Party ${index + 1}: choose whether this party already signed or will sign during the session.`
			)
		}
		// Date and place are required for a pre-signed upload, and only for parties
		// marked pre-signed when several parties share the document.
		const needsSignedFacts =
			normalized.mode === "pre_signed" && (!applies || party.signingStatus === "pre_signed")
		if (needsSignedFacts && !party.signedLocation) {
			errors.push(`Party ${index + 1}: Place of signing is required.`)
		}
		if (needsSignedFacts && !party.signedAt) {
			errors.push(`Party ${index + 1}: enter the signing date.`)
		}
	})
	if (options?.requireWitnessEmail !== false) {
		errors.push(...witnessPartyEmailErrors(normalized, options?.clientEmail))
	}
	return { valid: errors.length === 0, errors }
}
