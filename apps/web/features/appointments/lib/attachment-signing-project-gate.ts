/**
 * Whether an appointment attachment already has a usable signing project.
 *
 * A QuickSign row with null signingProvider and no DocOnChain UUID is an incomplete
 * draft (often left over from DC bootstrap). Those must still show Initiate so
 * createMeetingDocumentProject can stamp signingProvider=qsign.
 */
export function isInitiatedQsignAttachment(att: {
	quicksignProjectId?: string | null
	signingProvider?: string | null
}): boolean {
	return Boolean(att.quicksignProjectId?.trim()) && att.signingProvider === "qsign"
}

export function attachmentNeedsSigningProjectInitiation(att: {
	quicksignProjectId?: string | null
	signingProvider?: string | null
	doconchainProjectUuid?: string | null
}): boolean {
	if (att.doconchainProjectUuid?.trim()) return false
	if (isInitiatedQsignAttachment(att)) return false
	return true
}
