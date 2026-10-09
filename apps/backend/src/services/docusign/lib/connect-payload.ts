/**
 * Read what QLegal needs out of a DocuSign Connect delivery (DS-HOOK-1).
 *
 * Only the envelope id and the event name are taken. The delivery is *a signal
 * that something changed*, not a source of truth: acting on the body's own view
 * of who signed would mean trusting a payload to tell us a notarial act occurred.
 * The handler re-reads state from DocuSign instead, which is the same path the
 * existing sync uses and is already known to be correct.
 *
 * Kept pure so envelope extraction is testable without HTTP or a database.
 */

export type DocusignConnectDelivery = {
	envelopeId: string
	/** Lower-cased event name, e.g. `recipient-completed`, `envelope-completed`. */
	event: string | null
}

function firstString(...values: unknown[]): string | null {
	for (const value of values) {
		if (typeof value === "string" && value.trim()) return value.trim()
	}
	return null
}

/**
 * Extract the envelope id from either Connect shape.
 *
 * The modern JSON payload nests it under `data.envelopeId`; the older one puts
 * `envelopeStatus.envelopeId` at the top level. Both are accepted so an account
 * configured either way works without anyone having to notice which.
 */
export function parseDocusignConnectDelivery(json: unknown): DocusignConnectDelivery | null {
	if (!json || typeof json !== "object") return null
	const body = json as Record<string, unknown>

	const data = (body.data ?? {}) as Record<string, unknown>
	const envelopeStatus = (body.envelopeStatus ?? {}) as Record<string, unknown>

	const envelopeId = firstString(
		data.envelopeId,
		envelopeStatus.envelopeId,
		body.envelopeId,
		(data.envelopeSummary as Record<string, unknown> | undefined)?.envelopeId
	)
	if (!envelopeId) return null

	const event = firstString(body.event, body.eventName, envelopeStatus.status)
	return { envelopeId, event: event?.toLowerCase() ?? null }
}

/**
 * Events worth acting on. Anything else is acknowledged and ignored: DocuSign
 * will happily deliver events we did not subscribe to, and an unknown event is
 * not a reason to log an error or to refuse the delivery.
 */
const ACTIONABLE = new Set([
	"recipient-completed",
	"recipient-signed",
	"recipient-declined",
	"envelope-completed",
	"envelope-signed",
	"envelope-declined",
	"envelope-voided",
])

export function isActionableDocusignEvent(event: string | null): boolean {
	if (!event) return true // No event named: re-checking costs one read and is safe.
	return ACTIONABLE.has(event)
}
