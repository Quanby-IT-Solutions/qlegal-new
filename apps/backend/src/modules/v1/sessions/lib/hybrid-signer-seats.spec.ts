import {
	buildHybridSetupSlots,
	expandGuestRolesForPartyGuests,
	hybridSignerSeats,
	validateHybridGuests,
} from "./hybrid-signer-seats"

describe("hybridSignerSeats", () => {
	it("gives the first principal seat to the booking client", () => {
		expect(
			hybridSignerSeats({
				sessionSignerSlots: [
					{ role: "enp" },
					{ role: "principal" },
					{ role: "principal" },
					{ role: "witness" },
				],
			})
		).toEqual({ hasBookingClientSeat: true, guestRoles: ["principal", "witness"] })
	})

	it("falls back to sessionSignerRoles when no slots were quoted", () => {
		expect(
			hybridSignerSeats({ sessionSignerSlots: [], sessionSignerRoles: ["enp", "witness"] })
		).toEqual({ hasBookingClientSeat: false, guestRoles: ["witness"] })
	})
})

describe("buildHybridSetupSlots", () => {
	it("fills guest seats from invites by role", () => {
		const updatedAt = new Date("2026-09-28T01:00:00.000Z")
		const slots = buildHybridSetupSlots({
			hasBookingClientSeat: true,
			guestRoles: ["principal", "witness"],
			clientAppearanceMode: "in_person",
			invites: [
				{
					inviteeEmail: "w@example.com",
					intendedRole: "witness",
					appearanceMode: "remote",
					updatedAt,
				},
			],
		})
		expect(slots).toEqual([
			{
				role: "principal",
				isBookingClient: true,
				email: null,
				appearanceMode: "in_person",
				invitedAt: null,
				name: null,
				principalCapacity: null,
				signingStatus: null,
				attendsSession: true,
			},
			{
				role: "principal",
				isBookingClient: false,
				email: null,
				appearanceMode: null,
				invitedAt: null,
				name: null,
				principalCapacity: null,
				signingStatus: null,
				attendsSession: true,
			},
			{
				role: "witness",
				isBookingClient: false,
				email: "w@example.com",
				appearanceMode: "remote",
				invitedAt: updatedAt.toISOString(),
				name: null,
				principalCapacity: null,
				signingStatus: null,
				attendsSession: true,
			},
		])
	})

	it("prefills email, name, and IEN/REN from upload parties when no invite exists yet", () => {
		const slots = buildHybridSetupSlots({
			hasBookingClientSeat: true,
			guestRoles: ["principal", "witness"],
			clientAppearanceMode: null,
			invites: [],
			partyGuests: [
				{
					email: "principal2@qlegal.local",
					intendedRole: "principal",
					name: "Ana Reyes",
					principalCapacity: "individual",
					appearanceMode: "in_person",
				},
				{
					email: "witness@example.com",
					intendedRole: "witness",
					name: "Jose Cruz",
					principalCapacity: null,
					appearanceMode: "remote",
				},
			],
		})
		expect(slots).toEqual([
			{
				role: "principal",
				isBookingClient: true,
				email: null,
				appearanceMode: null,
				invitedAt: null,
				name: null,
				principalCapacity: null,
				signingStatus: null,
				attendsSession: true,
			},
			{
				role: "principal",
				isBookingClient: false,
				email: "principal2@qlegal.local",
				appearanceMode: "in_person",
				invitedAt: null,
				name: "Ana Reyes",
				principalCapacity: "individual",
				signingStatus: null,
				attendsSession: true,
			},
			{
				role: "witness",
				isBookingClient: false,
				email: "witness@example.com",
				appearanceMode: "remote",
				invitedAt: null,
				name: "Jose Cruz",
				principalCapacity: null,
				signingStatus: null,
				attendsSession: true,
			},
		])
	})

	it("fills IEN/REN from the upload when a backfilled invite still has no mode", () => {
		const updatedAt = new Date("2026-09-28T01:00:00.000Z")
		const slots = buildHybridSetupSlots({
			hasBookingClientSeat: true,
			guestRoles: ["principal"],
			clientAppearanceMode: null,
			invites: [
				{
					inviteeEmail: "principal2@qlegal.local",
					intendedRole: "principal",
					appearanceMode: null,
					updatedAt,
				},
			],
			partyGuests: [
				{
					email: "principal2@qlegal.local",
					intendedRole: "principal",
					name: "Ana Reyes",
					principalCapacity: "representative",
					appearanceMode: "in_person",
				},
			],
		})
		expect(slots[1]).toMatchObject({
			email: "principal2@qlegal.local",
			name: "Ana Reyes",
			principalCapacity: "representative",
			appearanceMode: "in_person",
			invitedAt: null,
		})
	})

	it("does not overwrite a mode the notary already saved", () => {
		const updatedAt = new Date("2026-09-28T01:00:00.000Z")
		const slots = buildHybridSetupSlots({
			hasBookingClientSeat: true,
			guestRoles: ["principal"],
			clientAppearanceMode: null,
			invites: [
				{
					inviteeEmail: "principal2@qlegal.local",
					intendedRole: "principal",
					appearanceMode: "remote",
					updatedAt,
				},
			],
			partyGuests: [
				{
					email: "principal2@qlegal.local",
					intendedRole: "principal",
					name: "Ana Reyes",
					appearanceMode: "in_person",
				},
			],
		})
		expect(slots[1]).toMatchObject({
			appearanceMode: "remote",
			invitedAt: updatedAt.toISOString(),
		})
	})
})


	it("shows every additional upload signer even when the quote only reserved one guest seat", () => {
		const slots = buildHybridSetupSlots({
			hasBookingClientSeat: true,
			guestRoles: ["witness"],
			clientAppearanceMode: null,
			invites: [],
			partyGuests: [
				{
					email: "p2@qlegal.local",
					intendedRole: "principal",
					name: "Principal Two",
					appearanceMode: "in_person",
				},
				{
					email: "p3@qlegal.local",
					intendedRole: "principal",
					name: "Principal Three",
					appearanceMode: "remote",
				},
				{
					email: "w1@qlegal.local",
					intendedRole: "witness",
					name: "Witness One",
					appearanceMode: "in_person",
				},
				{
					email: "w2@qlegal.local",
					intendedRole: "witness",
					name: "Witness Two",
					appearanceMode: "remote",
				},
				{
					email: "p4@qlegal.local",
					intendedRole: "principal",
					name: "Principal Four",
					appearanceMode: "in_person",
				},
			],
		})
		expect(slots.filter(slot => !slot.isBookingClient).map(slot => slot.email)).toEqual([
			"w1@qlegal.local",
			"p2@qlegal.local",
			"p3@qlegal.local",
			"w2@qlegal.local",
			"p4@qlegal.local",
		])
		expect(slots.map(slot => slot.appearanceMode)).toEqual([
			null,
			"in_person",
			"in_person",
			"remote",
			"remote",
			"in_person",
		])
		expect(slots.every(slot => slot.attendsSession)).toBe(true)
	})

	it("appends pre-signed parties as display-only rows that do not consume a seat", () => {
		const slots = buildHybridSetupSlots({
			hasBookingClientSeat: true,
			guestRoles: ["witness"],
			clientAppearanceMode: null,
			invites: [],
			partyGuests: [
				{
					email: "live@qlegal.local",
					intendedRole: "witness",
					name: "Live Witness",
					appearanceMode: "remote",
					signingStatus: "to_sign",
					attendsSession: true,
				},
				{
					email: "signed@qlegal.local",
					intendedRole: "principal",
					name: "Already Signed",
					appearanceMode: "in_person",
					signingStatus: "pre_signed",
					attendsSession: false,
				},
			],
		})
		expect(slots).toHaveLength(3)
		expect(slots[1]).toMatchObject({
			email: "live@qlegal.local",
			appearanceMode: "remote",
			attendsSession: true,
			signingStatus: "to_sign",
			invitedAt: null,
		})
		expect(slots[2]).toMatchObject({
			email: "signed@qlegal.local",
			name: "Already Signed",
			appearanceMode: "in_person",
			attendsSession: false,
			signingStatus: "pre_signed",
			invitedAt: null,
		})
	})

	it("keeps a party without an email visible", () => {
		const slots = buildHybridSetupSlots({
			hasBookingClientSeat: true,
			guestRoles: [],
			clientAppearanceMode: null,
			invites: [],
			partyGuests: [
				{
					email: null,
					intendedRole: "witness",
					name: "No Email Witness",
					attendsSession: true,
				},
			],
		})
		expect(slots[1]).toMatchObject({
			role: "witness",
			email: null,
			name: "No Email Witness",
			attendsSession: true,
		})
	})

describe("validateHybridGuests", () => {
	it("rejects more guests of a role than the quote allows", () => {
		expect(
			validateHybridGuests(
				["witness"],
				[
					{ role: "witness", email: "a@example.com" },
					{ role: "witness", email: "b@example.com" },
				]
			)
		).toBe("The quote allows 1 additional witness.")
	})

	it("rejects duplicate emails", () => {
		expect(
			validateHybridGuests(
				["principal", "witness"],
				[
					{ role: "principal", email: "a@example.com" },
					{ role: "witness", email: "A@example.com" },
				]
			)
		).toBe("A@example.com is listed more than once.")
	})

	it("allows leaving seats empty", () => {
		expect(validateHybridGuests(["principal", "witness"], [])).toBeNull()
	})

	it("allows every attending upload signer after the quoted seats are expanded", () => {
		const roles = expandGuestRolesForPartyGuests(
			["witness"],
			[
				{ email: "a@example.com", intendedRole: "principal", attendsSession: true },
				{ email: "b@example.com", intendedRole: "principal", attendsSession: true },
				{ email: "c@example.com", intendedRole: "witness", attendsSession: true },
				{ email: "d@example.com", intendedRole: "witness", attendsSession: true },
			]
		)
		expect(
			validateHybridGuests(roles, [
				{ role: "principal", email: "a@example.com" },
				{ role: "principal", email: "b@example.com" },
				{ role: "witness", email: "c@example.com" },
				{ role: "witness", email: "d@example.com" },
			])
		).toBeNull()
	})
})

describe("expandGuestRolesForPartyGuests", () => {
	it("appends attending upload roles that do not fit the quoted seats", () => {
		expect(
			expandGuestRolesForPartyGuests(
				["witness"],
				[
					{ email: "w@example.com", intendedRole: "witness", attendsSession: true },
					{ email: "p2@example.com", intendedRole: "principal", attendsSession: true },
					{ email: "p3@example.com", intendedRole: "principal", attendsSession: true },
					{
						email: "signed@example.com",
						intendedRole: "principal",
						attendsSession: false,
					},
				]
			)
		).toEqual(["witness", "principal", "principal"])
	})
})
