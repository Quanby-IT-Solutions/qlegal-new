import type { NotarizedRevisionErrorCode } from "@repo/contracts"

/** `data.code` from an oRPC error, else null. */
export function revisionErrorCode(error: unknown): NotarizedRevisionErrorCode | null {
	if (!error || typeof error !== "object") return null
	const data = (error as { data?: unknown }).data
	if (!data || typeof data !== "object") return null
	const code = (data as { code?: unknown }).code
	return typeof code === "string" ? (code as NotarizedRevisionErrorCode) : null
}

export const STALE_DRAFT_COPY =
	"Someone published another correction or changed this draft — reload to continue from the latest copy."

const ERROR_COPY: Partial<Record<NotarizedRevisionErrorCode, string>> = {
	DRAFT_STALE: STALE_DRAFT_COPY,
	REVISION_BASE_STALE: STALE_DRAFT_COPY,
	DIFF_CHANGED:
		"The changes no longer match what you reviewed. Close this dialog, check the changes, and publish again.",
	ENTRY_VOIDED: "This notarial book entry has been voided, so a corrected copy cannot be issued.",
	TEXT_OVERFLOW:
		"A text box does not fit its box. Resize the box or shorten the text before publishing.",
	UNSUPPORTED_CHARACTERS:
		"This text contains characters that cannot be printed (for example emoji or Chinese characters). Use letters, numbers and common punctuation. ñ and é are fine.",
	ORIGINAL_UNAVAILABLE:
		"The original file is missing or unreadable, so a corrected copy cannot be built.",
	ORIGINAL_INTEGRITY:
		"The original file is missing or unreadable, so a corrected copy cannot be built.",
	REVISION_BUSY: "This document is busy. Try again in a moment.",
	NOT_REVISABLE: "Only sealed QSign packages with a QS code can be corrected.",
}

/** User-facing copy for a revision API error. */
export function revisionErrorMessage(error: unknown, fallback = "Something went wrong."): string {
	const code = revisionErrorCode(error)
	if (code && ERROR_COPY[code]) return ERROR_COPY[code]!
	if (error instanceof Error && error.message.trim()) return error.message
	return fallback
}

/** 409s that mean "reload": the draft or its base moved underneath the editor. */
export function isStaleRevisionError(error: unknown): boolean {
	const code = revisionErrorCode(error)
	return code === "DRAFT_STALE" || code === "REVISION_BASE_STALE"
}
