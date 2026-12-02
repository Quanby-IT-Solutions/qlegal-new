import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

/** Which file could not be sealed, and why, read from the oRPC error the server sent. */
export type QsignSealFailure = {
	/** Stable server code (`PDF_TOO_LARGE`, `SEAL_TIMEOUT`, ...), or null when none came. */
	code: string | null
	/** The file the server named, or null when it did not. */
	fileName: string | null
	/** A sentence a person can act on. */
	reason: string
	/** Support reference for a generic seal failure. Null when the server sent none. */
	incidentId: string | null
}

/** Used only when the server sent no message of its own (a bare 500 or a network failure). */
const REASON_BY_CODE: Record<string, string> = {
	PDF_TOO_LARGE:
		"This file is larger than the limit for signing. Compress it, or split it into smaller files.",
	PDF_TOO_MANY_PAGES:
		"This file has more pages than the limit for signing. Split it into smaller files.",
	PDF_TOO_SLOW: "This file took too long to prepare for signing. Export it as a new, smaller PDF.",
	PDF_ENCRYPTED:
		"This PDF is password-protected or encrypted. Remove the protection and re-upload it.",
	PDF_UNREADABLE: "This file could not be read as a PDF. Export it as a new PDF and re-upload it.",
	PDF_UNUSUAL_STRUCTURE:
		"This file has an unusual structure. Export it as a new PDF and re-upload it.",
	SEAL_TIMEOUT:
		"Sealing this document took too long, so nothing was changed. Try again in a moment. If it keeps happening, export it as a new, smaller PDF.",
	SEAL_FAILED: "This document could not be sealed.",
	SIGNING_BUSY: "Someone else is finishing a step on this document. Try again in a moment.",
}

const GENERIC = /^(internal server error|bad request|something went wrong\.? please try again\.?)$/i

function dataOf(error: unknown): Record<string, unknown> {
	if (typeof error !== "object" || error === null) return {}
	const data = (error as { data?: unknown }).data
	return typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {}
}

export function describeSealFailure(error: unknown, fallback: string): QsignSealFailure {
	const data = dataOf(error)
	const code = typeof data.code === "string" && data.code ? data.code : null
	const fileName =
		typeof data.fileName === "string" && data.fileName.trim() ? data.fileName.trim() : null
	const message = getOrpcMutationErrorMessage(error, "").trim()
	const reason =
		message && !GENERIC.test(message)
			? message
			: ((code && REASON_BY_CODE[code]) ?? (message || fallback))
	const incidentId =
		typeof data.incidentId === "string" && data.incidentId.trim() ? data.incidentId.trim() : null
	return { code, fileName, reason, incidentId }
}

/** One line for a toast: the file, then why. */
export function sealFailureText(failure: QsignSealFailure): string {
	return failure.fileName ? `${failure.fileName}: ${failure.reason}` : failure.reason
}
