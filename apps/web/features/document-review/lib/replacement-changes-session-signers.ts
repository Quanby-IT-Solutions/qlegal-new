import {
	REPLACEMENT_CHANGES_SESSION_SIGNERS,
	REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE,
	REPLACEMENT_CHANGES_SESSION_SIGNERS_ENP,
	replacementChangesSessionSignersMessage,
} from "@repo/contracts"

import { dismissMobileBanner, showMobileBanner } from "@/core/lib/mobile-banner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

const MAX_DEPTH = 6

/** Stable sonner id so a repeated replace failure shows one toast. */
export const REPLACEMENT_CHANGES_SESSION_SIGNERS_TOAST_ID = "replacement-changes-session-signers"

function scan(value: unknown, depth: number): boolean {
	if (value === null || value === undefined || depth > MAX_DEPTH) return false
	if (typeof value === "string") {
		return (
			value === REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE ||
			value === REPLACEMENT_CHANGES_SESSION_SIGNERS ||
			value === REPLACEMENT_CHANGES_SESSION_SIGNERS_ENP
		)
	}
	if (typeof value !== "object") return false
	const record = value as Record<string, unknown>
	if (
		record.code === REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE ||
		record.message === REPLACEMENT_CHANGES_SESSION_SIGNERS ||
		record.message === REPLACEMENT_CHANGES_SESSION_SIGNERS_ENP
	) {
		return true
	}
	for (const key of ["data", "body", "error", "cause"]) {
		if (scan(record[key], depth + 1)) return true
	}
	return false
}

/** True when replacing a document was blocked because it would change a paid quote's signers. */
export function isReplacementChangesSessionSignersError(error: unknown): boolean {
	return scan(error, 0)
}

/**
 * Role-aware copy for that paid-quote signing block. The server message is the client wording;
 * ENPs get the notary-facing sentence instead of "Ask your notary".
 */
export function replacementChangesSessionSignersToastMessage(
	error: unknown,
	viewer: "client" | "assigned-enp",
	fallback: string
): string {
	if (isReplacementChangesSessionSignersError(error)) {
		return replacementChangesSessionSignersMessage(viewer)
	}
	return getOrpcMutationErrorMessage(error, fallback)
}

const replaceFailureBannerId = (requestId: string) => `replace-review-file:${requestId}`

/**
 * Phone-only banner for a failed replace or upload of a review document. Toasts are hidden below
 * md, so the failure shows here, with the same wording and id as the toast.
 */
export function showReplacementFailureBanner(
	error: unknown,
	viewer: "client" | "assigned-enp",
	fallback: string,
	requestId: string
): void {
	showMobileBanner({
		id: isReplacementChangesSessionSignersError(error)
			? REPLACEMENT_CHANGES_SESSION_SIGNERS_TOAST_ID
			: replaceFailureBannerId(requestId),
		title: replacementChangesSessionSignersToastMessage(error, viewer, fallback),
	})
}

/** Clears the phone banner once a replace or upload goes through. */
export function dismissReplacementFailureBanner(requestId: string): void {
	dismissMobileBanner(replaceFailureBannerId(requestId))
	dismissMobileBanner(REPLACEMENT_CHANGES_SESSION_SIGNERS_TOAST_ID)
}
