import type { CtcComplianceForm, EnbAccessRequest } from "@repo/contracts"
import { formatEnbEntryRequested } from "@repo/contracts"

export function resolveRequesterComplianceForm(
	request: EnbAccessRequest
): CtcComplianceForm | null {
	if (request.enbComplianceForm) {
		return request.enbComplianceForm
	}

	// Legacy requests submitted before compliance form storage.
	const purpose = request.lawfulPurpose?.trim()
	if (!purpose) return null

	const entryRequested =
		formatEnbEntryRequested({
			bookNo: request.bookNo,
			entryNumber: request.entryNumber,
		}) || "—"

	return {
		requestingPartyIdentityCheck: "—",
		notarialActDate: "—",
		documentType: request.registryActTitle?.trim() || "—",
		principalNames: request.requesterName.trim() || "—",
		purposeOfRequest: purpose,
		entryRequested,
		lawEnforcementCourtOrderAttached: false,
		paymentMethod: request.requesterPaymentMethod === "online" ? "online" : "cash",
	}
}
