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
		if (!trimmed || trimmed === "SESSION_RECORDING") continue
		if (/\.(pdf|docx?)$/i.test(trimmed)) continue
		return trimmed
	}

	const fallback = args.fallbackTitle?.trim()
	return fallback && fallback.length > 0 ? fallback : "document"
}
