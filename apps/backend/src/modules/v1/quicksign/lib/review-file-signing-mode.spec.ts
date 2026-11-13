import {
	preSignedInvitedPartyEmailsFromSigningDetails,
	toSignInvitedPartyEmailsFromSigningDetails,
	toSignUserIdsFromSigningDetails,
} from "./review-file-signing-mode"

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

	it("ignores stale all-Unsigned parties when mode is already pre_signed", () => {
		const details = {
			mode: "pre_signed",
			parties: [{ partyIndex: 0, name: "Client", signingStatus: "to_sign" }],
		}
		expect(
			toSignUserIdsFromSigningDetails(details, { clientUserId: "client", emailByUserId }).size
		).toBe(0)
	})

	it("returns an empty set for missing details", () => {
		expect(
			toSignUserIdsFromSigningDetails(null, { clientUserId: "client", emailByUserId }).size
		).toBe(0)
	})
})

describe("preSignedInvitedPartyEmailsFromSigningDetails", () => {
	it("returns invited pre-signed parties and skips the client and Unsigned rows", () => {
		const details = {
			mode: "pre_signed",
			parties: [
				{ partyIndex: 0, name: "Client", signingStatus: "pre_signed" },
				{
					partyIndex: 1,
					name: "Janine",
					email: "Janine@Example.com",
					role: "witness",
					signingStatus: "to_sign",
				},
				{
					partyIndex: 2,
					name: "Josie",
					email: "josie@example.com",
					role: "principal",
					signingStatus: "pre_signed",
				},
			],
		}
		expect(preSignedInvitedPartyEmailsFromSigningDetails(details)).toEqual([
			{ email: "josie@example.com", role: "principal" },
		])
	})

	it("returns an empty list when details are missing", () => {
		expect(preSignedInvitedPartyEmailsFromSigningDetails(null)).toEqual([])
	})
})

describe("toSignInvitedPartyEmailsFromSigningDetails", () => {
	it("returns only Unsigned invited parties (skips client and Pre-signed)", () => {
		const details = {
			mode: "pre_signed",
			parties: [
				{ partyIndex: 0, name: "Client", signingStatus: "to_sign" },
				{
					partyIndex: 1,
					name: "Janine",
					email: "Janine@Example.com",
					role: "witness",
					signingStatus: "to_sign",
				},
				{
					partyIndex: 2,
					name: "Josie",
					email: "josie@example.com",
					role: "principal",
					signingStatus: "pre_signed",
				},
			],
		}
		expect(toSignInvitedPartyEmailsFromSigningDetails(details)).toEqual([
			{ email: "janine@example.com", role: "witness" },
		])
	})

	it("returns empty when every party is stale all-Unsigned under pre_signed mode", () => {
		const details = {
			mode: "pre_signed",
			parties: [
				{ partyIndex: 0, name: "Client", signingStatus: "to_sign" },
				{ partyIndex: 1, email: "a@example.com", signingStatus: "to_sign" },
			],
		}
		expect(toSignInvitedPartyEmailsFromSigningDetails(details)).toEqual([])
	})
})
