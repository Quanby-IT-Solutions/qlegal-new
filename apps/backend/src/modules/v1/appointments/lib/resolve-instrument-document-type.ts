/** Stored `appointment_documents.document_type` for a LiveKit session recording. */
export const SESSION_RECORDING_DOCUMENT_TYPE = "SESSION_RECORDING"

/** True when a meeting document is a session recording, not a notarization instrument. */
export function isSessionRecordingDocumentType(
	documentType: string | null | undefined
): boolean {
	return documentType?.trim() === SESSION_RECORDING_DOCUMENT_TYPE
}
/**
 * Prefer the instrument chosen on the quote (including Other) over the request title.
 * The request title is only a fallback when no per-file document type was saved.
 */
export function resolveInstrumentDocumentType(args: {
	documentType?: string | null
	reviewRequestTitle?: string | null
	appointmentTitle?: string | null
	fallbackTitle?: string | null
}): string {
	const candidates = [
		args.documentType,
		args.reviewRequestTitle,
		args.appointmentTitle,
		args.fallbackTitle,
	]

	for (const candidate of candidates) {
		const trimmed = candidate?.trim()
		if (!trimmed || isSessionRecordingDocumentType(trimmed)) continue
		if (/\.(pdf|docx?)$/i.test(trimmed)) continue
		return trimmed
	}

	const fallback = args.fallbackTitle?.trim()
	return fallback && fallback.length > 0 ? fallback : "document"
}
