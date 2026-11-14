import { parseGuestInviteLinkMessage } from "./guest-invite-link"

describe("parseGuestInviteLinkMessage", () => {
	it("extracts a meeting invite link and leaves the intro as the body", () => {
		const parsed = parseGuestInviteLinkMessage(
			[
				'Hi, I invited you as a witness for "Deed of Sale".',
				"Use this link to join:",
				"",
				"https://notario.ph/appointments/apt-1/meeting?guest=tok",
			].join("\n")
		)
		expect(parsed).toEqual({
			joinUrl: "https://notario.ph/appointments/apt-1/meeting?guest=tok",
			kind: "meeting",
			body: 'Hi, I invited you as a witness for "Deed of Sale".\nUse this link to join:',
		})
	})

	it("extracts an in-person signing invite link", () => {
		const parsed = parseGuestInviteLinkMessage(
			"Hi, I invited you as a principal.\nUse this link to join:\n\nhttps://app.test/appointments/apt-2/ien-sign?role=principal"
		)
		expect(parsed?.kind).toBe("signing")
		expect(parsed?.joinUrl).toBe("https://app.test/appointments/apt-2/ien-sign?role=principal")
	})

	it("returns null for ordinary chat text", () => {
		expect(parseGuestInviteLinkMessage("See you tomorrow")).toBeNull()
		expect(parseGuestInviteLinkMessage("https://example.com/docs/not-an-invite")).toBeNull()
	})
})
