type SessionMode = "remote" | "in_person" | "hybrid"
type AppointmentPurpose = "consultation" | "notarization" | string | null | undefined

export type ClientSelectableQuoteChannel = "paymongo" | "external" | "cash"

/**
 * Which payment methods a client may pick when the ENP left quotePaymentChannel unset.
 * PayMongo is offered for consultation and notarization quotes; cash is in-person or remote
 * notarization (REN).
 */
export function resolveClientSelectableQuoteChannels(input: {
	sessionMode: SessionMode
	appointmentPurpose?: AppointmentPurpose
	paymongoAvailable: boolean
	hasExternalDetails: boolean
}): ClientSelectableQuoteChannel[] {
	const channels: ClientSelectableQuoteChannel[] = []
	const purpose = input.appointmentPurpose ?? "notarization"
	const isRen = input.sessionMode === "remote" && purpose === "notarization"
	const isInPerson = input.sessionMode === "in_person"

	if (input.paymongoAvailable) {
		channels.push("paymongo")
	}
	if (input.hasExternalDetails) {
		channels.push("external")
	}
	if (isInPerson || isRen) {
		channels.push("cash")
	}
	return channels
}
