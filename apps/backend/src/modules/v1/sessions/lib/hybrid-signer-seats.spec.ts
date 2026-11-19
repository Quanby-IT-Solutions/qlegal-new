import {
	buildHybridSetupSlots,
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
			},
			{
				role: "principal",
				isBookingClient: false,
				email: null,
				appearanceMode: null,
				invitedAt: null,
				name: null,
				principalCapacity: null,
			},
			{
				role: "witness",
				isBookingClient: false,
				email: "w@example.com",
				appearanceMode: "remote",
				invitedAt: updatedAt.toISOString(),
				name: null,
				principalCapacity: null,
			},
		])
	})

	it("prefills email and name from upload parties when no invite exists yet", () => {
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
				},
				{
					email: "witness@example.com",
					intendedRole: "witness",
					name: "Jose Cruz",
					principalCapacity: null,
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
			},
			{
				role: "principal",
				isBookingClient: false,
				email: "principal2@qlegal.local",
				appearanceMode: null,
				invitedAt: null,
				name: "Ana Reyes",
				principalCapacity: "individual",
			},
			{
				role: "witness",
				isBookingClient: false,
				email: "witness@example.com",
				appearanceMode: null,
				invitedAt: null,
				name: "Jose Cruz",
				principalCapacity: null,
			},
		])
	})

	it("keeps an existing invite and attaches the matching upload name", () => {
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
				},
			],
		})
		expect(slots[1]).toMatchObject({
			email: "principal2@qlegal.local",
			name: "Ana Reyes",
			principalCapacity: "representative",
			appearanceMode: null,
			invitedAt: updatedAt.toISOString(),
		})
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
})
