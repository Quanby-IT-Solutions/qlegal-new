import { createHash } from "node:crypto"

export function normalizeInviteEmail(email: string): string {
	return email.trim().toLowerCase()
}

function urlFingerprint(joinUrl: string): string {
	return createHash("sha256").update(joinUrl.trim(), "utf8").digest("hex").slice(0, 16)
}

/**
 * Unique per appointment + invitee + kind + exact link, so retries of the same
 * invite do not duplicate a QChat message, but a reschedule with a new URL can.
 */
export function guestInviteQchatDedupeKey(args: {
	appointmentId: string
	recipientEmail: string
	inviteKind: "meeting" | "signing"
	joinUrl: string
}): string {
	const email = normalizeInviteEmail(args.recipientEmail)
	return `guest-invite-qchat:${args.appointmentId}:${email}:${args.inviteKind}:${urlFingerprint(args.joinUrl)}`
}

export function buildGuestInviteQchatContent(args: {
	appointmentTitle?: string | null
	intendedRole?: "principal" | "witness"
	joinUrl: string
	rescheduled?: boolean
}): string {
	const roleLabel = args.intendedRole === "principal" ? "a principal" : "a witness"
	const title = (args.appointmentTitle ?? "").trim()
	const doc = title ? ` for "${title}"` : ""
	const intro = args.rescheduled
		? `Hi, the session I invited you to as ${roleLabel}${doc} was rescheduled.`
		: `Hi, I invited you as ${roleLabel}${doc}.`
	return `${intro}\nUse this link to join:\n\n${args.joinUrl.trim()}`
}
