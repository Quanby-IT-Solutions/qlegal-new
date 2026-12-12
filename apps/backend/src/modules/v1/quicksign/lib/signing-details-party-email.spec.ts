import { replacePartyEmailInSigningDetails } from "./signing-details-party-email"

const details = {
	mode: "live",
	parties: [
		{ partyIndex: 0, name: "Ana Cruz", email: "old@example.com" },
		{ partyIndex: 1, name: "Ben Reyes", email: "Old@Example.com", role: "client" },
		{ partyIndex: 2, name: "Carla Diaz", email: "carla@example.com", role: "witness" },
	],
}

describe("replacePartyEmailInSigningDetails", () => {
	it("replaces the added party's email case-insensitively and keeps everything else", () => {
		const next = replacePartyEmailInSigningDetails(details, "old@example.com", "New@Example.com")
		expect(next?.parties[1]).toEqual({ ...details.parties[1], email: "new@example.com" })
		expect(next?.parties[2]).toBe(details.parties[2])
		expect(next?.mode).toBe("live")
		expect(details.parties[1]!.email).toBe("Old@Example.com")
	})

	it("never touches party 0 (the booking client)", () => {
		const next = replacePartyEmailInSigningDetails(details, "old@example.com", "new@example.com")
		expect(next?.parties[0]).toBe(details.parties[0])
	})

	it("returns null when nothing matches or the input is unusable", () => {
		expect(
			replacePartyEmailInSigningDetails(details, "nobody@example.com", "x@example.com")
		).toBeNull()
		expect(replacePartyEmailInSigningDetails(details, "a@example.com", "a@example.com")).toBeNull()
		expect(replacePartyEmailInSigningDetails(null, "a@example.com", "b@example.com")).toBeNull()
		expect(replacePartyEmailInSigningDetails({ parties: "x" }, "a@x.com", "b@x.com")).toBeNull()
	})
})
