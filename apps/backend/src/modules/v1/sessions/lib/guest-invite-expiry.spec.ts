import {
	GUEST_INVITE_AFTER_SCHEDULE_MS,
	GUEST_INVITE_MIN_TTL_MS,
	computeGuestInviteExpiresAt,
} from "./guest-invite-expiry"

describe("computeGuestInviteExpiresAt", () => {
	const now = new Date("2026-09-08T08:00:00.000Z")

	it("uses the 48h minimum when no schedule is set", () => {
		expect(computeGuestInviteExpiresAt({ now }).toISOString()).toBe(
			new Date(now.getTime() + GUEST_INVITE_MIN_TTL_MS).toISOString()
		)
	})

	it("extends past a later signer schedule so early invites stay valid", () => {
		const scheduledAt = new Date("2026-09-12T09:00:00.000Z")
		expect(computeGuestInviteExpiresAt({ now, scheduledAt }).toISOString()).toBe(
			new Date(scheduledAt.getTime() + GUEST_INVITE_AFTER_SCHEDULE_MS).toISOString()
		)
	})

	it("keeps the 48h floor when schedule-plus-buffer is sooner than that", () => {
		const scheduledAt = new Date("2026-09-01T10:00:00.000Z")
		expect(computeGuestInviteExpiresAt({ now, scheduledAt }).toISOString()).toBe(
			new Date(now.getTime() + GUEST_INVITE_MIN_TTL_MS).toISOString()
		)
	})
})
