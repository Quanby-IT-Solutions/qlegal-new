import { buildSessionGuestInviteEmail } from "./session-guest-invite-email"

const base = {
	enpName: "Atty. Christian Lotino Montesor",
	appointmentTitle: "Affidavit of Loss",
	intendedRoleLabel: "a witness",
	joinMeetingUrl: "http://localhost:3001/appointments/abc/guest",
}

describe("buildSessionGuestInviteEmail", () => {
	it("uses live-meeting copy for remote hybrid guests", () => {
		const mail = buildSessionGuestInviteEmail({
			...base,
			sessionMode: "hybrid",
			appearanceMode: "remote",
		})

		expect(mail.subject).toContain("notarization session")
		expect(mail.text).toContain("join a live notarization session")
		expect(mail.html).toContain("Join live meeting")
		expect(mail.html).not.toContain("appear in person")
	})

	it("uses in-person copy for hybrid guests marked in person", () => {
		const mail = buildSessionGuestInviteEmail({
			...base,
			sessionMode: "hybrid",
			appearanceMode: "in_person",
		})

		expect(mail.subject).toContain("appear in person")
		expect(mail.text).toContain("appear in person at the notary's office")
		expect(mail.html).toContain("Check in for in-person session")
		expect(mail.html).not.toContain("Join live meeting")
		expect(mail.html).toContain(base.joinMeetingUrl)
	})
})
