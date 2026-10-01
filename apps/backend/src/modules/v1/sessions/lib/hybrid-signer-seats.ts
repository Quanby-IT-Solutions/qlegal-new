import type { HybridSignerSetupSlot, SignerAppearanceMode } from "@repo/contracts"

type SeatRole = "principal" | "witness"

export interface HybridGuestInviteRow {
	inviteeEmail: string
	intendedRole: SeatRole | null
	appearanceMode: SignerAppearanceMode | null
	updatedAt: Date
}

/**
 * Non-ENP seats from the quote. The first principal seat belongs to the booking client;
 * every other seat is filled by an emailed guest.
 */
export function hybridSignerSeats(input: {
	sessionSignerSlots?: Array<{ role: string }> | null
	sessionSignerRoles?: string[] | null
}): { hasBookingClientSeat: boolean; guestRoles: SeatRole[] } {
	const slotRoles = (input.sessionSignerSlots ?? []).map(slot => slot.role)
	const roles = slotRoles.length > 0 ? slotRoles : (input.sessionSignerRoles ?? [])
	const seatRoles = roles.filter(
		(role): role is SeatRole => role === "principal" || role === "witness"
	)
	const bookingIndex = seatRoles.indexOf("principal")
	return {
		hasBookingClientSeat: bookingIndex >= 0,
		guestRoles: seatRoles.filter((_, index) => index !== bookingIndex),
	}
}

/** Fits existing invites into guest seats by role, in invite order. */
export function buildHybridSetupSlots(input: {
	hasBookingClientSeat: boolean
	guestRoles: SeatRole[]
	clientAppearanceMode: SignerAppearanceMode | null
	invites: HybridGuestInviteRow[]
}): HybridSignerSetupSlot[] {
	const remaining = [...input.invites]
	const slots: HybridSignerSetupSlot[] = []
	if (input.hasBookingClientSeat) {
		slots.push({
			role: "principal",
			isBookingClient: true,
			email: null,
			appearanceMode: input.clientAppearanceMode,
			invitedAt: null,
		})
	}
	for (const role of input.guestRoles) {
		const index = remaining.findIndex(invite => (invite.intendedRole ?? "witness") === role)
		const invite = index >= 0 ? remaining.splice(index, 1)[0] : undefined
		slots.push({
			role,
			isBookingClient: false,
			email: invite?.inviteeEmail ?? null,
			appearanceMode: invite?.appearanceMode ?? null,
			invitedAt: invite ? invite.updatedAt.toISOString() : null,
		})
	}
	return slots
}

/** Returns an error message when the guests do not fit the quoted seats. */
export function validateHybridGuests(
	guestRoles: SeatRole[],
	guests: Array<{ role: SeatRole; email: string }>
): string | null {
	const emails = new Set<string>()
	for (const guest of guests) {
		const email = guest.email.trim().toLowerCase()
		if (emails.has(email)) return `${guest.email} is listed more than once.`
		emails.add(email)
	}
	for (const role of ["principal", "witness"] as const) {
		const allowed = guestRoles.filter(r => r === role).length
		const requested = guests.filter(g => g.role === role).length
		if (requested > allowed) {
			return `The quote allows ${allowed} additional ${role}${allowed === 1 ? "" : "s"}.`
		}
	}
	return null
}
