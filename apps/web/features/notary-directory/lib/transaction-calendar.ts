import {
	addDays,
	endOfMonth,
	endOfWeek,
	format,
	isValid,
	parseISO,
	startOfMonth,
	startOfWeek,
} from "date-fns"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { isAppointmentRescheduledWaiting } from "@/features/appointments/lib/labels"
import { isClientEndedAppointmentComplete } from "@/features/notary-directory/lib/client-transaction-rows"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"

/**
 * What the Transactions calendar shows a booking as.
 *
 * Only bookings that went somewhere make the calendar: paid (the principal accepted the
 * quote and the session is confirmed or running), free (fee waived, e.g. staff OFW
 * consult), completed (the session ended and the work is finished — same rule as the
 * Transactions list), rescheduled (confirmed, waiting on the new start window), or
 * cancelled. A booking still waiting on a quote is not a transaction yet — it lives in
 * the list view with the uploads.
 *
 * Finished work is never labelled Rescheduled just because it was moved earlier, and
 * never left as Paid once the notarization is complete.
 */
export type TransactionStatus = "paid" | "free" | "completed" | "rescheduled" | "cancelled"

export const TRANSACTION_STATUSES: { key: TransactionStatus; label: string }[] = [
	{ key: "paid", label: "Paid" },
	{ key: "free", label: "Free" },
	{ key: "completed", label: "Completed" },
	{ key: "rescheduled", label: "Rescheduled" },
	{ key: "cancelled", label: "Cancelled" },
]

export type TransactionService = "all" | "notarization" | "consultation"

export const TRANSACTION_SERVICES: { key: TransactionService; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "notarization", label: "Notarizations" },
	{ key: "consultation", label: "Consultations" },
]

type ClassifiableAppointment = Pick<
	Appointment,
	| "status"
	| "rescheduledAt"
	| "canStart"
	| "appointmentPurpose"
	| "enbSigningStatus"
	| "quotePaymentChannel"
	| "bookingPaymentMethod"
>

export function isWaivedAppointmentFee(
	appointment: Pick<Appointment, "quotePaymentChannel" | "bookingPaymentMethod">
): boolean {
	return (
		appointment.quotePaymentChannel === "waived" || appointment.bookingPaymentMethod === "waived"
	)
}

/** Free consultations (e.g. staff OFW) belong on ENP Appointments, not Transactions. */
export function isWaivedConsultationAppointment(
	appointment: Pick<
		Appointment,
		"appointmentPurpose" | "quotePaymentChannel" | "bookingPaymentMethod"
	>
): boolean {
	return (
		isConsultationOnlyPurpose(appointment.appointmentPurpose) && isWaivedAppointmentFee(appointment)
	)
}

export function transactionStatus(
	appointment: ClassifiableAppointment,
	opts?: { notarizationComplete?: boolean | null }
): TransactionStatus | null {
	if (appointment.status === "cancelled" || appointment.status === "declined") return "cancelled"
	if (
		appointment.status !== "confirmed" &&
		appointment.status !== "in_session" &&
		appointment.status !== "ended"
	) {
		return null
	}
	// Same "finished work" rule as the client's Transactions list and details page.
	if (appointment.status === "ended" && isClientEndedAppointmentComplete(appointment, opts)) {
		return "completed"
	}
	// Only while the confirmed booking is waiting on the new start window — not after
	// the session has started or ended, even if it was moved earlier.
	if (isAppointmentRescheduledWaiting(appointment)) return "rescheduled"
	return isWaivedAppointmentFee(appointment) ? "free" : "paid"
}

export function matchesTransactionService(
	appointment: Pick<Appointment, "appointmentPurpose">,
	service: TransactionService
): boolean {
	if (service === "all") return true
	return isConsultationOnlyPurpose(appointment.appointmentPurpose) === (service === "consultation")
}

/**
 * ENP Transactions calendar/list predicate: service tab match, excluding waived consultations
 * (those belong on Appointments → Sessions).
 */
export function matchesEnpTransactionsAppointment(
	appointment: Pick<
		Appointment,
		"appointmentPurpose" | "quotePaymentChannel" | "bookingPaymentMethod"
	>,
	service: TransactionService
): boolean {
	return (
		matchesTransactionService(appointment, service) && !isWaivedConsultationAppointment(appointment)
	)
}

export function transactionDayKey(date: Date): string {
	return format(date, "yyyy-MM-dd")
}

export function transactionStart(appointment: Pick<Appointment, "scheduledAt">): Date | null {
	const date = parseISO(appointment.scheduledAt)
	return isValid(date) ? date : null
}

export type CalendarTransaction<T extends Appointment = Appointment> = {
	appointment: T
	status: TransactionStatus
	start: Date
	end: Date
}

/** Linked uploads that have finished notarization, keyed by approved appointment id. */
export function notarizationCompleteByAppointment(
	uploads: Pick<DocumentReviewRequest, "approvedAppointmentId" | "notarizationComplete">[]
): Map<string, boolean> {
	const map = new Map<string, boolean>()
	for (const upload of uploads) {
		const linkedId = upload.approvedAppointmentId?.trim()
		if (linkedId && upload.notarizationComplete === true && !map.has(linkedId)) {
			map.set(linkedId, true)
		}
	}
	return map
}

/** Calendar-worthy bookings by local day, each day earliest first. */
export function groupTransactionsByDay<T extends Appointment>(
	appointments: T[],
	completeByAppointment?: ReadonlyMap<string, boolean>
): Map<string, CalendarTransaction<T>[]> {
	const byDay = new Map<string, CalendarTransaction<T>[]>()
	for (const appointment of appointments) {
		const status = transactionStatus(appointment, {
			notarizationComplete: completeByAppointment?.get(appointment.id) ?? null,
		})
		const start = transactionStart(appointment)
		if (!status || !start) continue
		const end = new Date(start.getTime() + appointment.durationMinutes * 60_000)
		const key = transactionDayKey(start)
		const day = byDay.get(key) ?? []
		day.push({ appointment, status, start, end })
		byDay.set(key, day)
	}
	for (const day of byDay.values()) day.sort((a, b) => a.start.getTime() - b.start.getTime())
	return byDay
}

/** Every day the month grid draws: whole weeks, Sunday first, covering the month. */
export function monthGridDays(month: Date): Date[] {
	const first = startOfWeek(startOfMonth(month))
	const last = endOfWeek(endOfMonth(month))
	const days: Date[] = []
	for (let day = first; day <= last; day = addDays(day, 1)) days.push(day)
	return days
}

/**
 * The other party on a booking, from where the viewer sits.
 *
 * An ENP's Transactions page holds both sides of their work — bookings they notarize and
 * bookings where they are the client of another notary — so each row names whoever is
 * across the table: the client when the viewer is the notary, the notary otherwise.
 */
export function transactionCounterpart(
	appointment: Pick<Appointment, "enpId" | "enpName" | "clientName" | "appointmentPurpose">,
	viewerId: string | undefined
): { role: "Client" | "Notary" | "Lawyer"; name: string } {
	if (viewerId && appointment.enpId === viewerId) {
		return { role: "Client", name: appointment.clientName }
	}
	return {
		role: isConsultationOnlyPurpose(appointment.appointmentPurpose) ? "Lawyer" : "Notary",
		name: appointment.enpName,
	}
}

/** Both sides of an ENP's bookings in one list, each booking once. */
export function mergeAppointmentLists<T extends Pick<Appointment, "id">>(...lists: T[][]): T[] {
	const byId = new Map<string, T>()
	for (const list of lists) for (const item of list) if (!byId.has(item.id)) byId.set(item.id, item)
	return [...byId.values()]
}

/**
 * Which upload each booking came from, by appointment id.
 *
 * Most transactions start as an upload: the notary quotes it, the client pays, and the
 * booking is created from it. The upload's page holds the whole story — details, timeline,
 * documents — so a transaction opens there. Split meetings point back through their
 * child ids.
 */
export function uploadIdsByAppointment(
	uploads: Pick<
		DocumentReviewRequest,
		"id" | "quoteAppointmentId" | "approvedAppointmentId" | "childAppointmentIds"
	>[]
): Map<string, string> {
	const byAppointment = new Map<string, string>()
	for (const upload of uploads) {
		const ids = [
			upload.approvedAppointmentId,
			upload.quoteAppointmentId,
			...(upload.childAppointmentIds ?? []),
		]
		for (const id of ids) if (id && !byAppointment.has(id)) byAppointment.set(id, upload.id)
	}
	return byAppointment
}

export type TransactionViewDetailsDestination =
	| { kind: "sheet" }
	| { kind: "upload"; uploadId: string }
	| { kind: "appointment"; appointmentId: string }

/**
 * Where Transactions "View details" goes.
 *
 * Upload-linked bookings open the upload's page. A finished session used to open the ledger
 * sheet for everyone; with `endedOpensPage` (the client's list) it opens the same transaction
 * page as a scheduled one instead, where the Completed status, the notarized document and the
 * payment receipt are all reachable. Without an upload the page is the booking's own page.
 * ENPs keep the ledger sheet for finished sessions, and invited signers (who have neither
 * page) keep it too.
 *
 * `opensPage` is for surfaces that should never use the sheet: every non-guest booking
 * opens its upload page or, if there is no upload, the booking's own page.
 */
export function transactionViewDetailsDestination(
	appointment: Pick<Appointment, "id" | "status"> &
		Partial<Pick<Appointment, "viewerIsGuestInvitee">>,
	uploadIdByAppointment: ReadonlyMap<string, string>,
	options: { endedOpensPage?: boolean; opensPage?: boolean } = {}
): TransactionViewDetailsDestination {
	const ended = appointment.status === "ended"
	const preferPage = options.opensPage === true || options.endedOpensPage === true
	if (ended && !preferPage) return { kind: "sheet" }
	const uploadId = uploadIdByAppointment.get(appointment.id)
	if (uploadId) return { kind: "upload", uploadId }
	if ((options.opensPage === true || ended) && appointment.viewerIsGuestInvitee !== true) {
		return { kind: "appointment", appointmentId: appointment.id }
	}
	return { kind: "sheet" }
}
