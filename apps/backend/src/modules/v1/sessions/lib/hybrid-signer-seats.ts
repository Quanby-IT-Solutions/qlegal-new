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

export type HybridPartyGuestPrefill = {
	email: string
	intendedRole: SeatRole
	name?: string | null
	principalCapacity?: "individual" | "representative" | null
	appearanceMode?: SignerAppearanceMode | null
}

/** Fits existing invites into guest seats by role, in invite order. */
export function buildHybridSetupSlots(input: {
	hasBookingClientSeat: boolean
	guestRoles: SeatRole[]
	clientAppearanceMode: SignerAppearanceMode | null
	invites: HybridGuestInviteRow[]
	/** Upload-form parties, used to prefill email, name, and IEN/REN when no invite mode exists yet. */
	partyGuests?: HybridPartyGuestPrefill[]
}): HybridSignerSetupSlot[] {
	const remainingInvites = [...input.invites]
	const remainingParties = [...(input.partyGuests ?? [])]
	const usedEmails = new Set<string>()
	const slots: HybridSignerSetupSlot[] = []
	if (input.hasBookingClientSeat) {
		slots.push({
			role: "principal",
			isBookingClient: true,
			email: null,
			appearanceMode: input.clientAppearanceMode,
			invitedAt: null,
			name: null,
			principalCapacity: null,
		})
	}
	for (const role of input.guestRoles) {
		const inviteIndex = remainingInvites.findIndex(
			invite => (invite.intendedRole ?? "witness") === role
		)
		const invite = inviteIndex >= 0 ? remainingInvites.splice(inviteIndex, 1)[0] : undefined
		const inviteEmail = invite?.inviteeEmail ?? null
		if (inviteEmail) usedEmails.add(inviteEmail)
		let party = inviteEmail
			? remainingParties.find(guest => guest.email === inviteEmail)
			: undefined
		if (party) {
			remainingParties.splice(remainingParties.indexOf(party), 1)
		} else {
			const partyIndex = remainingParties.findIndex(
				guest => guest.intendedRole === role && !usedEmails.has(guest.email)
			)
			party = partyIndex >= 0 ? remainingParties.splice(partyIndex, 1)[0] : undefined
			if (party) usedEmails.add(party.email)
		}
		slots.push({
			role,
			isBookingClient: false,
			email: inviteEmail ?? party?.email ?? null,
			// Invite mode wins once the notary has saved one. Otherwise use the upload choice.
			appearanceMode: invite?.appearanceMode ?? party?.appearanceMode ?? null,
			// Only a saved/delivered invite mode counts as a sent link. A preset upload mode
			// must not look like the meeting link already went out.
			invitedAt: invite?.appearanceMode ? invite.updatedAt.toISOString() : null,
			name: party?.name ?? null,
			principalCapacity: party?.principalCapacity ?? null,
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
