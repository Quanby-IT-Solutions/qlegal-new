import {
	CLIENT_ACCOUNT_ORG_INVITE_MESSAGE,
	decideOrgInviteEligibility,
	messageForOrgInviteEligibility,
	UNKNOWN_ACCOUNT_ORG_INVITE_MESSAGE,
} from "./org-invite-eligibility"

describe("decideOrgInviteEligibility", () => {
	it("rejects a new email with no Quanby account", () => {
		expect(decideOrgInviteEligibility({ userExists: false, hasEnpProfile: false })).toBe(
			"reject-unknown"
		)
	})

	it("allows an existing Electronic Notary", () => {
		expect(decideOrgInviteEligibility({ userExists: true, hasEnpProfile: true })).toBe("allow")
	})

	it("rejects an existing client account", () => {
		expect(decideOrgInviteEligibility({ userExists: true, hasEnpProfile: false })).toBe(
			"reject-client"
		)
	})

	it("maps rejections to the matching messages", () => {
		expect(messageForOrgInviteEligibility("allow")).toBeNull()
		expect(messageForOrgInviteEligibility("reject-unknown")).toBe(
			UNKNOWN_ACCOUNT_ORG_INVITE_MESSAGE
		)
		expect(messageForOrgInviteEligibility("reject-client")).toBe(CLIENT_ACCOUNT_ORG_INVITE_MESSAGE)
	})
})
