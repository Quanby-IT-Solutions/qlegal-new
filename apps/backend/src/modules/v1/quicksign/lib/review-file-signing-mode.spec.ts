import { toSignUserIdsFromSigningDetails } from "./review-file-signing-mode"

jest.mock("@/common/database/database.client", () => ({ db: {} }))

describe("toSignUserIdsFromSigningDetails (QUA-297)", () => {
	const emailByUserId = new Map([
		["janine", "Janine@Example.com"],
		["josie", "josie@example.com"],
	])

	it("returns Unsigned parties matched by email, skipping Pre-signed", () => {
		const details = {
			mode: "pre_signed",
			parties: [
				{ partyIndex: 0, name: "Client", signingStatus: "pre_signed" },
				{ partyIndex: 1, name: "Janine", email: "janine@example.com", signingStatus: "to_sign" },
				{ partyIndex: 2, name: "Josie", email: "josie@example.com", signingStatus: "pre_signed" },
			],
		}
		const ids = toSignUserIdsFromSigningDetails(details, { clientUserId: "client", emailByUserId })
		expect([...ids]).toEqual(["janine"])
	})

	it("maps an Unsigned party 0 to the booking client", () => {
		const details = { parties: [{ partyIndex: 0, name: "Client", signingStatus: "to_sign" }] }
		const ids = toSignUserIdsFromSigningDetails(details, { clientUserId: "client", emailByUserId })
		expect([...ids]).toEqual(["client"])
	})

	it("returns an empty set for missing details", () => {
		expect(
			toSignUserIdsFromSigningDetails(null, { clientUserId: "client", emailByUserId }).size
		).toBe(0)
	})
})
