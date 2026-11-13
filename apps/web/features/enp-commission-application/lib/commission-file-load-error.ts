const STORAGE_MISSING_HINT =
	"Certificate file is missing from storage. Ask the ENP to re-upload it from Profile."

/** Maps Nest storage failures to an actionable Superadmin / ENP message. */
export function commissionFileLoadErrorMessage(raw: string, status?: number): string {
	const text = raw.trim()
	const lower = text.toLowerCase()
	if (
		lower.includes("file object not found in storage") ||
		lower.includes("object not found in local disk storage") ||
		lower.includes("object storage read failed") ||
		lower.includes("nosuchkey") ||
		status === 404 ||
		status === 502
	) {
		return STORAGE_MISSING_HINT
	}
	return text || `Could not load document (${status ?? "error"})`
}
