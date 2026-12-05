"use client"

import { SHARED_SESSION_ADMISSION_LINE } from "../lib/admission-mode-labels"
import { useHideSendQuoteMobileHints } from "../lib/send-quote-mobile-hints"

/** Static replacement for the shared-room / queued admission picker. */
export function SharedSessionAdmissionNotice() {
	const hideHelpers = useHideSendQuoteMobileHints()
	if (hideHelpers) return null
	return (
		<p className="text-muted-foreground text-sm leading-relaxed">{SHARED_SESSION_ADMISSION_LINE}</p>
	)
}
