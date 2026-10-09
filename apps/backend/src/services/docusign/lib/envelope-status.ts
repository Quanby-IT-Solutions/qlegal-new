/**
 * Envelope lifecycle predicates. Deliberately free of the DocuSign SDK and of
 * env.config so callers and tests can use them without loading either.
 */

/**
 * Whether an envelope has left the draft state and can no longer be tagged.
 *
 * DocuSign's Sender View "Send" button ships the envelope immediately, so a plot
 * link requested afterwards would try to re-tag a sent envelope and get HTTP 400.
 * Both plot paths — QuickSign and the live meeting — check this before calling
 * updateDraftSigners or createSenderView.
 */
export function isDocusignEnvelopeAlreadySent(status: string | null | undefined): boolean {
	const s = (status ?? "").trim().toLowerCase()
	return s === "sent" || s === "delivered" || s === "completed" || s === "signed"
}
