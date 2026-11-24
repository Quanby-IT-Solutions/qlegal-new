import {
	buildGuestInviteQchatContent,
	guestInviteQchatDedupeKey,
	normalizeInviteEmail,
} from "./guest-invite-qchat"

describe("guest-invite-qchat helpers", () => {
	it("normalizes invite emails", () => {
		expect(normalizeInviteEmail("  Ana@Example.COM ")).toBe("ana@example.com")
	})

	it("keeps the same dedupe key for retries of the same invite link", () => {
		const args = {
			appointmentId: "apt-1",
			recipientEmail: "  Ana@Example.COM ",
			inviteKind: "meeting" as const,
			joinUrl: "https://app.test/appointments/apt-1/meeting?guest=tok",
		}
		expect(guestInviteQchatDedupeKey(args)).toBe(
			guestInviteQchatDedupeKey({
				...args,
				recipientEmail: "ana@example.com",
			})
		)
	})

	it("uses a new dedupe key when the join URL changes after a reschedule", () => {
		const base = {
			appointmentId: "apt-1",
			recipientEmail: "ana@example.com",
			inviteKind: "meeting" as const,
		}
		expect(
			guestInviteQchatDedupeKey({
				...base,
				joinUrl: "https://app.test/appointments/apt-1/meeting?guest=tok-a",
			})
		).not.toBe(
			guestInviteQchatDedupeKey({
				...base,
				joinUrl: "https://app.test/appointments/apt-1/meeting?guest=tok-b",
			})
		)
	})

	it("builds a first-invite message that includes the role, title, and link", () => {
		const content = buildGuestInviteQchatContent({
			appointmentTitle: "Deed of Sale",
			intendedRole: "witness",
			joinUrl: "https://app.test/appointments/apt-1/meeting?guest=tok",
		})
		expect(content).toContain('I invited you as a witness for "Deed of Sale"')
		expect(content).toContain("https://app.test/appointments/apt-1/meeting?guest=tok")
	})

	it("builds a rescheduled message with the new link", () => {
		const content = buildGuestInviteQchatContent({
			appointmentTitle: "Deed of Sale",
			intendedRole: "principal",
			joinUrl: "https://app.test/appointments/apt-1/meeting?guest=tok-2",
			rescheduled: true,
		})
		expect(content).toContain("was rescheduled")
		expect(content).toContain("a principal")
		expect(content).toContain("guest=tok-2")
	})
})
