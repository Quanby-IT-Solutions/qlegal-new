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
		expect(mail.text).toContain("join a notarization session")
		expect(mail.html).toContain("Open meeting link")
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
		expect(mail.html).not.toContain("Open meeting link")
		expect(mail.html).toContain(base.joinMeetingUrl)
	})

	it("includes the scheduled time so early invites still inform the signer", () => {
		const mail = buildSessionGuestInviteEmail({
			...base,
			sessionMode: "remote",
			scheduledAtLabel: "Sep 10, 2026, 5:00 PM",
		})

		expect(mail.text).toContain("Scheduled: Sep 10, 2026, 5:00 PM")
		expect(mail.html).toContain("Sep 10, 2026, 5:00 PM")
		expect(mail.text).toContain("open the link early to prepare")
	})
})
