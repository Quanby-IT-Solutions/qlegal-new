import { formatEnbEntryRequested, type CtcComplianceForm } from "@repo/contracts"

import { isFutureDateKey } from "@/core/lib/manila-date-bounds"

export const DEFAULT_REQUESTING_PARTY_IDENTITY_CHECK = "E KYC (LIVENESS AND DETECTION)"

export interface EnbComplianceFormState {
	requesterName: string
	requestingPartyIdentityCheck: string
	notarialActDate: string
	documentType: string
	principalNames: string
	witnessNames: string
	purposeOfRequest: string
	entryRequested: string
	lawEnforcementCourtOrderAttached: boolean
	lawEnforcementNotes: string
	paymentMethod: "cash" | "online"
}

export function createDefaultEnbComplianceFormState(requesterName = ""): EnbComplianceFormState {
	return {
		requesterName,
		requestingPartyIdentityCheck: DEFAULT_REQUESTING_PARTY_IDENTITY_CHECK,
		notarialActDate: "",
		documentType: "",
		principalNames: "",
		witnessNames: "",
		purposeOfRequest: "",
		entryRequested: "",
		lawEnforcementCourtOrderAttached: false,
		lawEnforcementNotes: "",
		paymentMethod: "cash",
	}
}

export function createCtcCompliancePrefill(input: {
	requesterName: string
	documentTitle: string
	documentType?: string | null
	entryHint?: string | null
	registryBookNo?: string | null
	registryEntryNumber?: string | null
}): EnbComplianceFormState {
	const documentType = input.documentType?.trim()
		? `${input.documentType.trim()} — ${input.documentTitle}`
		: input.documentTitle

	return {
		...createDefaultEnbComplianceFormState(input.requesterName),
		documentType,
		principalNames: input.requesterName.trim(),
		entryRequested:
			input.entryHint?.trim() ||
			formatEnbEntryRequested({
				bookNo: input.registryBookNo,
				entryNumber: input.registryEntryNumber,
			}),
	}
}

export function validateEnbComplianceFormState(state: EnbComplianceFormState): string | null {
	if (!state.requesterName.trim()) {
		return "Requesting party is required."
	}
	if (
		!state.notarialActDate.trim() ||
		!state.documentType.trim() ||
		!state.principalNames.trim() ||
		!state.purposeOfRequest.trim() ||
		!state.entryRequested.trim()
	) {
		return "Notarial act date, type of notarial document, name of principals, purpose of the request, and entry requested are required."
	}
	if (isFutureDateKey(state.notarialActDate)) {
		return "The notarial act date can't be in the future."
	}
	if (state.lawEnforcementCourtOrderAttached && !state.lawEnforcementNotes.trim()) {
		return "Describe the court order when the requesting party is law enforcement."
	}
	return null
}

export function toEnbCompliancePayload(state: EnbComplianceFormState): CtcComplianceForm {
	return {
		requestingPartyIdentityCheck: state.requestingPartyIdentityCheck.trim(),
		notarialActDate: state.notarialActDate.trim(),
		documentType: state.documentType.trim(),
		principalNames: state.principalNames.trim(),
		witnessNames: state.witnessNames.trim() || undefined,
		purposeOfRequest: state.purposeOfRequest.trim(),
		entryRequested: state.entryRequested.trim(),
		lawEnforcementCourtOrderAttached: state.lawEnforcementCourtOrderAttached,
		lawEnforcementNotes: state.lawEnforcementNotes.trim() || undefined,
		paymentMethod: state.paymentMethod,
	}
}
