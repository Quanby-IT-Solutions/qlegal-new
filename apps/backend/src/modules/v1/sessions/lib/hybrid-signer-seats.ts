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
	email: string | null
	intendedRole: SeatRole
	name?: string | null
	principalCapacity?: "individual" | "representative" | null
	appearanceMode?: SignerAppearanceMode | null
	signingStatus?: "pre_signed" | "to_sign" | null
	attendsSession?: boolean
}

function normalizedEmail(value: string | null | undefined): string | null {
	const email = value?.trim().toLowerCase() ?? ""
	return email || null
}

function partyAttends(guest: HybridPartyGuestPrefill): boolean {
	return guest.attendsSession !== false
}

/**
 * Quoted guest seats plus a seat for every additional upload party who still attends.
 * Already-signed / pre-signed parties are display-only and are not added here.
 */
export function expandGuestRolesForPartyGuests(
	guestRoles: SeatRole[],
	partyGuests: HybridPartyGuestPrefill[]
): SeatRole[] {
	const remaining = partyGuests.filter(partyAttends)
	for (const role of guestRoles) {
		const index = remaining.findIndex(guest => guest.intendedRole === role)
		if (index >= 0) remaining.splice(index, 1)
	}
	return [...guestRoles, ...remaining.map(guest => guest.intendedRole)]
}

function toSetupSlot(input: {
	role: SeatRole
	isBookingClient: boolean
	email?: string | null
	appearanceMode?: SignerAppearanceMode | null
	invitedAt?: string | null
	name?: string | null
	principalCapacity?: "individual" | "representative" | null
	signingStatus?: "pre_signed" | "to_sign" | null
	attendsSession?: boolean
}): HybridSignerSetupSlot {
	return {
		role: input.role,
		isBookingClient: input.isBookingClient,
		email: normalizedEmail(input.email ?? null),
		appearanceMode: input.appearanceMode ?? null,
		invitedAt: input.invitedAt ?? null,
		name: input.name ?? null,
		principalCapacity: input.principalCapacity ?? null,
		signingStatus: input.signingStatus ?? null,
		attendsSession: input.attendsSession !== false,
	}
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
		slots.push(
			toSetupSlot({
				role: "principal",
				isBookingClient: true,
				appearanceMode: input.clientAppearanceMode,
			})
		)
	}
	const attendingRoles = expandGuestRolesForPartyGuests(input.guestRoles, remainingParties)
	for (const role of attendingRoles) {
		const inviteIndex = remainingInvites.findIndex(
			invite => (invite.intendedRole ?? "witness") === role
		)
		const invite = inviteIndex >= 0 ? remainingInvites.splice(inviteIndex, 1)[0] : undefined
		const inviteEmail = normalizedEmail(invite?.inviteeEmail ?? null)
		if (inviteEmail) usedEmails.add(inviteEmail)
		let party = inviteEmail
			? remainingParties.find(guest => normalizedEmail(guest.email) === inviteEmail)
			: undefined
		if (party) {
			remainingParties.splice(remainingParties.indexOf(party), 1)
		} else {
			const partyIndex = remainingParties.findIndex(guest => {
				if (!partyAttends(guest) || guest.intendedRole !== role) return false
				const email = normalizedEmail(guest.email)
				return !email || !usedEmails.has(email)
			})
			party = partyIndex >= 0 ? remainingParties.splice(partyIndex, 1)[0] : undefined
			const partyEmail = normalizedEmail(party?.email ?? null)
			if (partyEmail) usedEmails.add(partyEmail)
		}
		slots.push(
			toSetupSlot({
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
				signingStatus: party?.signingStatus ?? null,
				attendsSession: party ? partyAttends(party) : true,
			})
		)
	}
	// Pre-signed / already-signed parties still appear, but they do not take a session seat.
	for (const party of remainingParties) {
		if (partyAttends(party)) continue
		const email = normalizedEmail(party.email)
		if (email && usedEmails.has(email)) continue
		if (email) usedEmails.add(email)
		slots.push(
			toSetupSlot({
				role: party.intendedRole,
				isBookingClient: false,
				email,
				appearanceMode: party.appearanceMode ?? null,
				invitedAt: null,
				name: party.name ?? null,
				principalCapacity: party.principalCapacity ?? null,
				signingStatus: party.signingStatus ?? "pre_signed",
				attendsSession: false,
			})
		)
	}
	return slots
}

/** Returns an error message when the guests do not fit the quoted (or expanded) seats. */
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
