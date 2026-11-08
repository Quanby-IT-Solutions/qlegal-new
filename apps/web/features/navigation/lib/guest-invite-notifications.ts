import type { Appointment } from "@repo/contracts"

import { formatDistanceToNowStrict } from "date-fns"

const INVITE_NOTIFICATION_WINDOW_MS = 14 * 24 * 60 * 60 * 1000
const TRANSACTIONS_HREF = "/book-appointments"

export type GuestInviteNotificationItem = {
	id: string
	kind: "invite"
	title: string
	body: string
	time: string
	href: string
	urgency: "critical"
	sortAt: number
}

function toTimestamp(iso: string | Date | null | undefined): number {
	if (!iso) return 0
	const date = iso instanceof Date ? iso : new Date(iso)
	return date.getTime()
}

function formatNotificationTime(iso: string | Date | null | undefined): string {
	if (!iso) return "Just now"
	try {
		const date = iso instanceof Date ? iso : new Date(iso)
		return formatDistanceToNowStrict(date, { addSuffix: true })
	} catch {
		return ""
	}
}

/** Guest principal/witness invites for the signed-in user (not the booking client). */
export function buildGuestInviteNotifications(
	appointments: Appointment[],
	nowMs: number = Date.now()
): GuestInviteNotificationItem[] {
	return appointments
		.filter(appointment => appointment.viewerIsGuestInvitee === true)
		.filter(appointment => {
			const sortAt = toTimestamp(appointment.updatedAt ?? appointment.createdAt)
			return sortAt > 0 && nowMs - sortAt <= INVITE_NOTIFICATION_WINDOW_MS
		})
		.map(appointment => {
			const roleLabel =
				appointment.viewerInviteRole === "principal"
					? "principal"
					: appointment.viewerInviteRole === "witness"
						? "witness"
						: "signer"
			const sortAt = toTimestamp(appointment.updatedAt ?? appointment.createdAt)
			return {
				id: `invite-${appointment.id}`,
				kind: "invite" as const,
				title: "You’re invited to sign",
				body: `${appointment.enpName} · ${appointment.title} · as ${roleLabel}`,
				time: formatNotificationTime(appointment.updatedAt ?? appointment.createdAt),
				href: TRANSACTIONS_HREF,
				urgency: "critical" as const,
				sortAt,
			}
		})
}
