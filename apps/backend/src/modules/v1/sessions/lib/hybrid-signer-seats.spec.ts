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
			},
			{
				role: "principal",
				isBookingClient: false,
				email: null,
				appearanceMode: null,
				invitedAt: null,
			},
			{
				role: "witness",
				isBookingClient: false,
				email: "w@example.com",
				appearanceMode: "remote",
				invitedAt: updatedAt.toISOString(),
			},
		])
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
