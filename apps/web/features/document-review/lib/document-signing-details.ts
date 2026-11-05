import {
	HYBRID_PARTY_MODE_REQUIRED,
	partySigningStatusApplies,
	signingPartyDisplayName,
	signingPartyLegalNameError,
	storedSigningPartyRole,
	witnessPartyEmailErrors,
	type DocumentNotarizationMode,
	type DocumentSigningDetails,
	type DocumentSigningPartyDetail,
	type PartySigningStatus,
	type SigningMode,
	type SigningPartyRole,
} from "@repo/contracts"

import { isFutureDateKey } from "@/core/lib/manila-date-bounds"

export type SigningDetailsValidation = { valid: boolean; errors: string[] }

export function createEmptyParty(index: number): DocumentSigningPartyDetail {
	return {
		partyIndex: index,
		name: "",
		role: index === 0 ? undefined : "witness",
		email: null,
		signingStatus: null,
		appearanceMode: null,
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
	partyStructure: UploadPartyStructure = "individual",
	notarizationMode?: DocumentNotarizationMode | null
): DocumentSigningDetails {
	const principal = { ...createEmptyParty(0), name: principalName.trim() }
	return {
		mode: "live",
		partyStructure,
		principalCapacity: "individual",
		parties: partyStructure === "multiple" ? [principal, createEmptyParty(1)] : [principal],
		...(notarizationMode ? { notarizationMode } : {}),
	}
}

/** Mode a document is notarized in: its own choice, else the upload's session mode. */
export function effectiveDocumentNotarizationMode(
	value: Pick<DocumentSigningDetails, "notarizationMode">,
	sessionMode?: DocumentNotarizationMode | null
): DocumentNotarizationMode | null {
	return value.notarizationMode ?? sessionMode ?? null
}

export function normalizeSigningDetails(value: DocumentSigningDetails): DocumentSigningDetails {
	const parties = value.parties.map((party, index) => {
		const name = index === 0 ? party.name.trim() : signingPartyDisplayName(party)
		const role: SigningPartyRole | undefined =
			index === 0 ? undefined : storedSigningPartyRole(party.role)
		// FEAT-033: a valid per-signer status is kept on every document, single or multiple.
		const signingStatus: PartySigningStatus | null =
			party.signingStatus === "pre_signed" || party.signingStatus === "to_sign"
				? party.signingStatus
				: null
		const signsDuringSession = signingStatus === "to_sign"
		const appearanceMode =
			value.notarizationMode === "hybrid" &&
			(party.appearanceMode === "in_person" || party.appearanceMode === "remote")
				? party.appearanceMode
				: null
		return {
			...party,
			partyIndex: index,
			name,
			role,
			email: index === 0 ? null : party.email?.trim().toLowerCase() || null,
			signingStatus,
			appearanceMode,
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
		if (
			normalized.notarizationMode === "hybrid" &&
			party.appearanceMode !== "in_person" &&
			party.appearanceMode !== "remote"
		) {
			errors.push(`Party ${index + 1}: ${HYBRID_PARTY_MODE_REQUIRED}`)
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
		} else if (needsSignedFacts && party.signedAt && isFutureDateKey(party.signedAt)) {
			errors.push(`Party ${index + 1}: the signing date can't be in the future.`)
		}
	})
	if (options?.requireWitnessEmail !== false) {
		errors.push(...witnessPartyEmailErrors(normalized, options?.clientEmail))
	}
	return { valid: errors.length === 0, errors }
}
