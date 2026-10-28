import { ORPCError } from "@orpc/server"

function parseProposedSlotIso(iso: string): string {
	const parsed = new Date(iso)
	if (Number.isNaN(parsed.getTime())) {
		throw new ORPCError("BAD_REQUEST", { message: `Invalid proposed slot timestamp: ${iso}` })
	}
	return parsed.toISOString()
}

/**
 * Slots stored on `document_review_requests.proposed_slots` at create.
 * Consultations keep the slots the client already sent. A notarization with
 * no slots stores `scheduledNotarizationAt` as a single-element array.
 */
export function resolveCreateProposedSlots(input: {
	appointmentPurpose?: string | null
	proposedSlots?: readonly string[] | null
	scheduledNotarizationAt?: string | null
}): string[] {
	const proposedSlots = (input.proposedSlots ?? []).map(parseProposedSlotIso)
	const purpose = input.appointmentPurpose ?? "notarization"
	if (purpose === "consultation" || proposedSlots.length > 0) return proposedSlots

	const requested = input.scheduledNotarizationAt?.trim()
	if (!requested) return proposedSlots
	return [parseProposedSlotIso(requested)]
}
