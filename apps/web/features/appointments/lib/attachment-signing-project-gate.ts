/**
 * Whether meeting Docs should treat this attachment as past "Initiate Signing".
 *
 * Quote/bootstrap may attach a QuickSign draft with null signingProvider — that is
 * NOT initiated. createMeetingDocumentProject stamps signingProvider=qsign (and
 * usually pending_signatures). DocOnChain UUID means the legacy envelope exists.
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
