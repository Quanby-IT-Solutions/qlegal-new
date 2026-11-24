import { SHARED_SESSION_ADMISSION_LINE } from "../lib/admission-mode-labels"

/** Static replacement for the shared-room / queued admission picker. */
export function SharedSessionAdmissionNotice() {
	return (
		<p className="text-muted-foreground text-sm leading-relaxed">{SHARED_SESSION_ADMISSION_LINE}</p>
	)
}
