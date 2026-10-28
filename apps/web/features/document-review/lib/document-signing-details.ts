import {
	witnessPartyEmailErrors,
	type DocumentSigningDetails,
	type DocumentSigningPartyDetail,
	type SigningMode,
} from "@repo/contracts"

export type SigningDetailsValidation = { valid: boolean; errors: string[] }

export function createEmptyParty(index: number): DocumentSigningPartyDetail {
	return { partyIndex: index, name: "", email: null, signedAt: null, signedLocation: null }
}

export function createDefaultSigningDetails(principalName = ""): DocumentSigningDetails {
	return {
		mode: "live",
		partyStructure: "individual",
		principalCapacity: "individual",
		parties: [{ ...createEmptyParty(0), name: principalName.trim() }],
	}
}

export function normalizeSigningDetails(value: DocumentSigningDetails): DocumentSigningDetails {
	const parties = value.parties.map((party, index) => ({
		...party,
		partyIndex: index,
		name: party.name.trim(),
		email: index === 0 ? null : party.email?.trim().toLowerCase() || null,
		signedAt: party.signedAt?.trim() || null,
		signedLocation: party.signedLocation?.trim() || null,
	}))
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
			signedAt: null,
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
	normalized.parties.forEach((party, index) => {
		if (!party.name) errors.push(`Party ${index + 1}: enter the party name.`)
		if (!party.signedLocation) {
			errors.push(`Party ${index + 1}: Place of signing is required.`)
		}
		if (normalized.mode === "pre_signed" && !party.signedAt) {
			errors.push(`Party ${index + 1}: enter the signing date.`)
		}
	})
	if (options?.requireWitnessEmail !== false) {
		errors.push(...witnessPartyEmailErrors(normalized, options?.clientEmail))
	}
	return { valid: errors.length === 0, errors }
}
