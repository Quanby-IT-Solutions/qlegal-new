import { uploadListAnnotationsFromSigningDetails } from "./upload-list-annotations"

const emailByUserId = new Map([
	["client-1", "ana@example.com"],
	["ben-1", "ben@example.com"],
	["carla-1", "carla@example.com"],
])

describe("uploadListAnnotationsFromSigningDetails", () => {
	it("maps party 0 to the booking client and others by email", () => {
		const result = uploadListAnnotationsFromSigningDetails(
			{
				partyStructure: "multiple",
				parties: [
					{ partyIndex: 0, name: "Ana Cruz" },
					{ partyIndex: 1, name: "Ben Reyes", email: "BEN@example.com", role: "client" },
					{
						partyIndex: 2,
						firstName: "Carla",
						lastName: "Diaz",
						email: "carla@example.com",
						role: "witness",
					},
				],
			},
			{ clientUserId: "client-1", emailByUserId }
		)
		expect(result.onlyMe).toBe(false)
		expect(result.byUserId.get("client-1")).toEqual({
			uploadName: "Ana Cruz",
			uploadRole: "principal",
		})
		expect(result.byUserId.get("ben-1")).toEqual({
			uploadName: "Ben Reyes",
			uploadRole: "principal",
		})
		expect(result.byUserId.get("carla-1")).toEqual({
			uploadName: "Carla Diaz",
			uploadRole: "witness",
		})
	})

	it("flags an only-me document", () => {
		const result = uploadListAnnotationsFromSigningDetails(
			{ partyStructure: "individual", parties: [{ partyIndex: 0, name: "Ana Cruz" }] },
			{ clientUserId: "client-1", emailByUserId }
		)
		expect(result.onlyMe).toBe(true)
		expect(result.requesterOnly).toBe(false)
		expect([...result.byUserId.keys()]).toEqual(["client-1"])
	})

	it("leaves a requester-only uploader off the list", () => {
		const result = uploadListAnnotationsFromSigningDetails(
			{
				partyStructure: "multiple",
				parties: [
					{ partyIndex: 0, name: "Ana Cruz", requesterOnly: true },
					{ partyIndex: 1, name: "Ben Reyes", email: "ben@example.com", role: "client" },
				],
			},
			{ clientUserId: "client-1", emailByUserId }
		)
		expect(result.onlyMe).toBe(false)
		expect(result.requesterOnly).toBe(true)
		expect(result.byUserId.has("client-1")).toBe(false)
		expect(result.byUserId.has("ben-1")).toBe(true)
	})

	it("returns nothing without parties", () => {
		const result = uploadListAnnotationsFromSigningDetails(null, {
			clientUserId: "client-1",
			emailByUserId,
		})
		expect(result.byUserId.size).toBe(0)
		expect(result.onlyMe).toBe(false)
	})
})
