/** Prefer principal-selected instrument titles over upload filenames or QuickSign project titles. */
export function resolveInstrumentDocumentType(args: {
	documentType?: string | null
	reviewRequestTitle?: string | null
	appointmentTitle?: string | null
	fallbackTitle?: string | null
}): string {
	const candidates = [
		args.reviewRequestTitle,
		args.appointmentTitle,
		args.documentType,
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
