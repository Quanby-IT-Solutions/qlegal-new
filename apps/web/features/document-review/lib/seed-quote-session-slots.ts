import type { SessionSignerSlot } from "@repo/contracts"

/**
 * Apply one shared schedule to every signer slot on a quote line.
 *
 * The review-request API fills empty file `sessionSignerSlots` from each file's
 * `createdAt`, so later documents can have a different time than the client's
 * requested slot. Quote init should use one clock (`proposedSlots[0]` or the
 * dialog's default) for every document and every role.
 */
export function withSharedQuoteSchedule(
	slots: SessionSignerSlot[],
	scheduledAt: string
): SessionSignerSlot[] {
	return slots.map(slot => ({ ...slot, scheduledAt }))
}
