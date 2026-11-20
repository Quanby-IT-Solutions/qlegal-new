import { format, parseISO } from "date-fns"

import type { Appointment } from "@repo/contracts"

export type AppointmentLifecycleViewer = "client" | "enp"

export type AppointmentStatusSummary = {
	title: string
	description: string
	quoteTotalPhp: number | null
	quoteNotes: string | null
}

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function formatAppointmentDate(iso: string): string {
	return format(parseISO(iso), "MMM d, yyyy · h:mm a")
}

export function getAppointmentStatusSummary(
	appointment: Pick<
		Appointment,
		"status" | "confirmedAt" | "declineReason" | "quoteTotalPhp" | "quoteNotes"
	>,
	options?: { verifiedIenEnpTurn?: boolean }
): AppointmentStatusSummary {
	const quoteTotalPhp =
		typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0
			? appointment.quoteTotalPhp
			: null

	if (appointment.status === "quote_sent") {
		return {
			title: "Quote ready",
			description: quoteTotalPhp
				? `${formatPhp(quoteTotalPhp)} is ready for review.`
				: "Review the notary quote.",
			quoteTotalPhp,
			quoteNotes: appointment.quoteNotes ?? null,
		}
	}

	if (appointment.status === "confirmed") {
		return {
			title: "Appointment confirmed",
			description: appointment.confirmedAt
				? `On ${formatAppointmentDate(appointment.confirmedAt)}.`
				: "Your appointment is confirmed.",
			quoteTotalPhp: null,
			quoteNotes: null,
		}
	}

	if (appointment.status === "in_session") {
		return {
			title: "Session in progress",
			description:
				options?.verifiedIenEnpTurn === true
					? "You have signed. Your ENP is next to sign and seal the document."
					: "Return to the lobby when the meeting is active.",
			quoteTotalPhp: null,
			quoteNotes: null,
		}
	}

	if (appointment.status === "ended") {
		return {
			title: "Appointment complete",
			description: "Receipts and completed payment details are available here.",
			quoteTotalPhp: null,
			quoteNotes: null,
		}
	}

	if (appointment.status === "cancelled") {
		return {
			title: "Appointment cancelled",
			description: appointment.declineReason ?? "This appointment is no longer active.",
			quoteTotalPhp: null,
			quoteNotes: null,
		}
	}

	if (appointment.status === "declined") {
		return {
			title: "Request declined",
			description: appointment.declineReason ?? "The notary declined this appointment request.",
			quoteTotalPhp: null,
			quoteNotes: null,
		}
	}

	return {
		title: "Waiting for notary review",
		description: "Your notary will review the appointment and send the next step.",
		quoteTotalPhp: null,
		quoteNotes: null,
	}
}

export function getAppointmentNextAction({
	appointment,
	viewer,
	isAssignedEnp,
}: {
	appointment: Pick<Appointment, "status">
	viewer: AppointmentLifecycleViewer
	isAssignedEnp: boolean
}): string {
	if (appointment.status === "cancelled" || appointment.status === "declined") {
		return "No further action is available."
	}
	if (appointment.status === "ended") return "No further action is needed."
	if (appointment.status === "pending") {
		return viewer === "enp" && isAssignedEnp
			? "Send the quote to the principal."
			: "Wait for the ENP to send a quote."
	}
	if (appointment.status === "quote_sent") {
		return viewer === "enp" ? "Wait for the principal to pay." : "Review and pay the quote."
	}
	if (appointment.status === "in_session") return "Join the live notarial session."
	if (viewer === "enp" && isAssignedEnp) return "Start the live notarial session."
	return "Start the live session when the schedule window opens, or join if the notary already started."
}
