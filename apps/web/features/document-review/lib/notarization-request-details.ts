export interface NotarizationRequestDetails {
	purposeOfNotarization: string
	documentType: string
	scheduledNotarizationAt: string
}

export function createInitialNotarizationRequestDetails(): NotarizationRequestDetails {
	return { purposeOfNotarization: "", documentType: "", scheduledNotarizationAt: "" }
}

export function validateNotarizationRequestDetails(value: NotarizationRequestDetails): {
	valid: boolean
	errors: string[]
} {
	const errors: string[] = []
	if (!value.purposeOfNotarization.trim()) errors.push("Enter the purpose of notarization.")
	if (!value.documentType.trim()) errors.push("Enter the document type.")
	if (!value.scheduledNotarizationAt.trim())
		errors.push("Choose the notarization appointment time.")
	return { valid: errors.length === 0, errors }
}
