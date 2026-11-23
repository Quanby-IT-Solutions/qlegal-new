import { describe, expect, it } from "vitest"

import type { Appointment } from "@repo/contracts"

import { guestInviteJoinHref } from "@/features/notary-directory/lib/client-transaction-rows"

import { buildGuestInviteNotifications } from "./guest-invite-notifications"

function appointment(overrides: Partial<Appointment> & Pick<Appointment, "id">): Appointment {
	return {
		title: "SPA",
		enpName: "Atty. Reyes",
		clientId: "client-1",
		clientName: "Client",
		enpId: "enp-1",
		status: "confirmed",
		scheduledAt: "2026-11-01T02:00:00.000Z",
		durationMinutes: 60,
		location: null,
		isVirtual: true,
		meetingUrl: null,
		notes: null,
		description: null,
		notarizationType: "acknowledgment",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		documentsCount: 1,
		canStart: false,
		canRejoin: false,
		createdAt: new Date("2026-10-20T00:00:00.000Z"),
		updatedAt: new Date("2026-10-20T00:00:00.000Z"),
		...overrides,
	} as Appointment
}

describe("buildGuestInviteNotifications", () => {
	const now = new Date("2026-10-25T00:00:00.000Z").getTime()

	it("builds invite items for guest-invitee appointments", () => {
		const items = buildGuestInviteNotifications(
			[
				appointment({
					id: "apt-1",
					viewerIsGuestInvitee: true,
					viewerInviteRole: "witness",
					updatedAt: new Date("2026-10-24T12:00:00.000Z"),
				}),
				appointment({ id: "apt-own", viewerIsGuestInvitee: false }),
			],
			now
		)
		expect(items).toHaveLength(1)
		const invite = appointment({
			id: "apt-1",
			viewerIsGuestInvitee: true,
			viewerInviteRole: "witness",
			updatedAt: new Date("2026-10-24T12:00:00.000Z"),
		})
		expect(items[0]).toMatchObject({
			id: "invite-apt-1",
			kind: "invite",
			title: "You’re invited to sign",
			body: "Atty. Reyes · SPA · as witness",
			href: guestInviteJoinHref(invite),
			urgency: "critical",
		})
	})

	it("drops invites older than the notification window", () => {
		const items = buildGuestInviteNotifications(
			[
				appointment({
					id: "apt-old",
					viewerIsGuestInvitee: true,
					viewerInviteRole: "principal",
					updatedAt: new Date("2026-09-01T00:00:00.000Z"),
					createdAt: new Date("2026-09-01T00:00:00.000Z"),
				}),
			],
			now
		)
		expect(items).toEqual([])
	})
})
