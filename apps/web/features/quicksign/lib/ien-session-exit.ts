import { clearReviewQuicksignBootstrap } from "@/features/document-review/lib/review-quicksign-bootstrap"

import { clearPersistedQuicksignSession } from "./quicksign-session"

const REVIEW_INITIATED_STORAGE_PREFIX = "qs-review-all-initiated:"

export function clearIenReviewInitiatedStorage(reviewRequestId?: string | null): void {
	if (typeof window === "undefined") return
	try {
		if (reviewRequestId?.trim()) {
			sessionStorage.removeItem(`${REVIEW_INITIATED_STORAGE_PREFIX}${reviewRequestId}`)
			return
		}
		for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
			const key = sessionStorage.key(i)
			if (key?.startsWith(REVIEW_INITIATED_STORAGE_PREFIX)) {
				sessionStorage.removeItem(key)
			}
		}
	} catch {
		/* ignore */
	}
}

export function exitIenSession({
	navigate,
	reviewRequestId,
}: {
	navigate: (href: "/appointments") => void
	reviewRequestId?: string | null
}): void {
	clearPersistedQuicksignSession()
	clearReviewQuicksignBootstrap()
	clearIenReviewInitiatedStorage(reviewRequestId)
	navigate("/appointments")
}
