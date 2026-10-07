/** The fields of a payment intent the client-facing reference is read from. */
export type MeetingPaymentReferenceSource = {
	id: string
	status: string
	provider: string
	externalId: string | null
	metadata: Record<string, unknown> | null
}

/**
 * The reference a client quotes to support and sees on their receipt, or null.
 *
 * Only a succeeded payment has one. In order:
 * - an e-Snapped quote: its invoice number (`esnappedReferenceNo`), the number on the
 *   invoice the client was emailed;
 * - a gateway payment: the gateway's transaction id (`externalId`, written by the TLPE
 *   webhook when it marks the intent paid);
 * - a dev-simulated payment (staging): `SIM-` and the start of the intent id, because no
 *   gateway issued one. Derived here rather than stored, so `externalId` keeps meaning
 *   "the gateway's id" for the refund path, which sends it to the gateway.
 */
export function meetingPaymentReference(
	intent: MeetingPaymentReferenceSource | null
): string | null {
	if (!intent || intent.status !== "succeeded") return null
	const meta = intent.metadata ?? {}
	if (intent.provider === "esnapped") {
		const invoiceNo = meta.esnappedReferenceNo
		return typeof invoiceNo === "string" && invoiceNo.trim() ? invoiceNo.trim() : null
	}
	const gatewayId = intent.externalId?.trim()
	if (gatewayId) return gatewayId
	if (meta.simulatedDev === true) return `SIM-${intent.id.slice(0, 8).toUpperCase()}`
	return null
}
