import {
	endOfMonth,
	endOfWeek,
	isValid,
	isWithinInterval,
	parseISO,
	startOfMonth,
	startOfWeek,
} from "date-fns"

import {
	signerUsesIenSigningPath,
	type Appointment,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { buildIenSignHref } from "@/features/appointments/lib/meeting-access"
import type { SessionModeTab } from "@/features/document-review/lib/review-session-mode-tabs"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"
import { scNotarizationMode } from "@/features/registry/lib/sc-notarial-act-labels"

export type ClientTransactionTab =
	| "all"
	| "notarization"
	| "consultation"
	| "find-lawyer"
	| "find-notary"
export type ClientTransactionsView = "list" | "calendar" | "signing"
export type ClientTransactionKind = "notarization" | "ren" | "consultation"
export type ClientTransactionStatus =
	| "scheduled"
	| "rescheduled"
	| "in_session"
	| "completed"
	/** Session closed without a finished notarization (or consultation). */
	| "incomplete"
	| "cancelled"
	| "pending"
	| "quote_sent"
	/** Certified True Copy stages (RON-128). A denial is never shown as "Cancelled". */
	| "ctc_received"
	| "ctc_under_review"
	| "ctc_awaiting_payment"
	| "ctc_denied"
	| "ctc_paid_ready"
	| "ctc_released"
export type ClientDateFilter = "all" | "upcoming" | "past" | "week" | "month"

export type ClientTransactionRow = {
	id: string
	source: "appointment" | "upload"
	appointment: Appointment | null
	uploadId: string | null
	title: string
	reference: string
	kind: ClientTransactionKind
	/**
	 * Kept alongside [kind] because `kind` cannot express it: `in_person` and `hybrid` both
	 * collapse into `notarization` there, so the mode is only recoverable from this field.
	 */
	sessionMode: Appointment["sessionMode"] | null
	enpName: string
	start: Date | null
	amountPhp: number | null
	status: ClientTransactionStatus
	notarizationType: Appointment["notarizationType"] | null
	notes: string | null
	/** Viewer is on this booking only as an invited guest principal/witness. */
	viewerIsGuestInvitee: boolean
	viewerInviteRole: "principal" | "witness" | null
	/** True for client uploads that can return to the public ENP pool. */
	isPublicPoolUpload?: boolean
	hasAssignedEnp?: boolean
}

/**
 * CTO audit rows such as `cto_ai_agent_sig_c3`. Appointments and uploads have no
 * synthetic flag, so the client list matches this narrow title pattern only.
 * Nothing is deleted.
 */
const SYNTHETIC_CLIENT_TRANSACTION_TITLE = /^cto_ai_agent_[a-z0-9_]+$/i

export function isSyntheticClientTransactionTitle(title: string | null | undefined): boolean {
	return SYNTHETIC_CLIENT_TRANSACTION_TITLE.test(title?.trim() ?? "")
}

/**
 * True while an invited guest still has something to do: the booking is not cancelled,
 * declined or ended and the notarial book is not complete. After that a "Join" or "Open
 * signing" link only leads to an access-denied or "session ended" page.
 */
export function guestInviteIsOpen(
	appointment: Pick<Appointment, "viewerIsGuestInvitee" | "status" | "enbSigningStatus">
): boolean {
	if (appointment.viewerIsGuestInvitee !== true) return false
	if (
		appointment.status === "ended" ||
		appointment.status === "cancelled" ||
		appointment.status === "declined"
	) {
		return false
	}
	return appointment.enbSigningStatus !== "completed"
}

/** Join / sign destination for an invited guest principal or witness; null once the invite is closed. */
export function guestInviteJoinHref(appointment: Appointment): string | null {
	if (!guestInviteIsOpen(appointment)) return null
	const role =
		appointment.viewerInviteRole === "principal" || appointment.viewerInviteRole === "witness"
			? appointment.viewerInviteRole
			: "witness"
	if (signerUsesIenSigningPath(appointment.sessionMode, appointment.viewerAppearanceMode)) {
		return buildIenSignHref({ appointmentId: appointment.id, role })
	}
	return `/appointments/${appointment.id}/lobby`
}

export function clientTransactionReference(id: string): string {
	const compact = id
		.replace(/[^a-z0-9]/gi, "")
		.slice(-6)
		.toUpperCase()
	return `REF-${compact || "000000"}`
}

export function clientTransactionKind(input: {
	appointmentPurpose?: string | null
	sessionMode?: string | null
}): ClientTransactionKind {
	if (isConsultationOnlyPurpose(input.appointmentPurpose)) return "consultation"
	if (input.sessionMode === "remote") return "ren"
	return "notarization"
}

/** The service half of the Type column: what was booked, ignoring how it is attended. */
export function clientTransactionService(kind: ClientTransactionKind): string {
	return kind === "consultation" ? "Consultation" : "Notarization"
}

/**
 * The Type column label: the service, then the mode in brackets — "Notarization (REN)".
 *
 * The column used to say "REN Session" for a remote notarization and a bare "Notarization" for
 * everything else — half service name, half mode name, with the mode shown for only one of the
 * three modes. A row reading "Notarization" was really an IEN or a Hybrid booking, and neither
 * word appeared anywhere.
 *
 * The service leads and the mode is bracketed because that is the question the column is asked
 * first: *is this a notarization or a consultation?* REN is an attendance mode, never a service
 * of its own, and the shape says so — the same way "Remote (REN)" reads in the upload dialog.
 *
 * A remote consultation is the one case that drops the bracket: every consultation is booked
 * remote, so "(REN)" there distinguishes nothing from nothing. The condition is on the *mode*
 * rather than on the kind because remote-only is a convention of the booking UI
 * (`reviewSessionModesForPurpose`), not an invariant of the schema — nothing in the contract or
 * the backend stops a consultation carrying another mode. If one ever does, the column says so
 * instead of quietly swallowing it.
 */
export function clientTransactionTypeLabel(
	row: Pick<ClientTransactionRow, "kind" | "sessionMode">
): string {
	const service = clientTransactionService(row.kind)
	// Nothing to qualify it with — an older row, or a source that never recorded the mode.
	if (!row.sessionMode) return service
	if (row.kind === "consultation" && row.sessionMode === "remote") return service
	return `${service} (${scNotarizationMode(row.sessionMode)})`
}

/**
 * Whether an `ended` booking is finished work from the client's point of view.
 * Shared by the transactions list and the details next-step banner so they cannot drift.
 */
export function isClientEndedAppointmentComplete(
	appointment: Pick<Appointment, "appointmentPurpose" | "enbSigningStatus">,
	opts?: { notarizationComplete?: boolean | null }
): boolean {
	if (isConsultationOnlyPurpose(appointment.appointmentPurpose)) return true
	if (opts?.notarizationComplete === true) return true
	return appointment.enbSigningStatus === "completed"
}

/**
 * Client-facing status for an appointment row.
 *
 * `ended` alone is not "Completed" — that label is reserved for finished work
 * (consultation ended, or notarization with ENB signing / linked review complete).
 * Otherwise the client sees "Session ended" so a closed empty meeting is not mistaken
 * for a successful notarization.
 */
export function clientStatusFromAppointment(
	appointment: Pick<
		Appointment,
		"status" | "appointmentPurpose" | "enbSigningStatus" | "rescheduledAt" | "canStart"
	>,
	opts?: { notarizationComplete?: boolean | null }
): ClientTransactionStatus {
	switch (appointment.status) {
		case "confirmed":
			return appointment.rescheduledAt !== null &&
				appointment.rescheduledAt !== undefined &&
				appointment.canStart === false
				? "rescheduled"
				: "scheduled"
		case "in_session":
			return "in_session"
		case "ended":
			// Completed only after the appointment has ended (ENP Done / publish to book)
			// and notarization work is finished.
			return isClientEndedAppointmentComplete(appointment, opts) ? "completed" : "incomplete"
		case "cancelled":
		case "declined":
			return "cancelled"
		case "quote_sent":
			return "quote_sent"
		default:
			return "pending"
	}
}

/** RON-128: the principal sees the CTC stage, never the underlying booking status. */
export function clientStatusFromCtcStage(
	stage: NonNullable<DocumentReviewRequest["ctc"]>["stage"]
): ClientTransactionStatus {
	switch (stage) {
		case "received":
			return "ctc_received"
		case "under_review":
			return "ctc_under_review"
		case "approved_awaiting_payment":
			return "ctc_awaiting_payment"
		case "denied":
			return "ctc_denied"
		case "paid_ready":
			return "ctc_paid_ready"
		case "certified_released":
			return "ctc_released"
		// RON-149: a cancelled CTC reads as cancelled, never its old stage.
		case "cancelled":
			return "cancelled"
	}
}

function clientStatusFromUpload(
	status: DocumentReviewRequest["status"]
): ClientTransactionStatus | null {
	switch (status) {
		case "open":
		case "pending":
		// Legacy pre-RON-124 CTC rows only; a current CTC shows its stage instead.
		case "awaiting_enp_approval":
			return "pending"
		case "quote_sent":
			return "quote_sent"
		case "rejected":
		case "declined":
		case "cancelled":
			return "cancelled"
		case "approved":
			return null
	}
}

function parseDate(value: string | Date | null | undefined): Date | null {
	if (!value) return null
	const date = value instanceof Date ? value : parseISO(value)
	return isValid(date) ? date : null
}

function uploadStart(upload: DocumentReviewRequest): Date | null {
	return (
		parseDate(upload.quoteScheduledAt) ??
		parseDate(upload.proposedSlots[0]) ??
		parseDate(upload.createdAt)
	)
}

function rowFromAppointment(
	appointment: Appointment,
	linkedUpload?: DocumentReviewRequest | null
): ClientTransactionRow {
	const notes = [appointment.notes, appointment.quoteNotes, appointment.description]
		.map(part => part?.trim())
		.filter(Boolean)
		.join("\n\n")
	return {
		id: appointment.id,
		source: "appointment",
		appointment,
		uploadId: null,
		title: appointment.title,
		reference: clientTransactionReference(appointment.id),
		kind: clientTransactionKind(appointment),
		sessionMode: appointment.sessionMode ?? null,
		enpName: appointment.enpName?.trim() || "Unassigned",
		start: parseDate(appointment.scheduledAt),
		amountPhp: typeof appointment.quoteTotalPhp === "number" ? appointment.quoteTotalPhp : null,
		status: linkedUpload?.ctc
			? clientStatusFromCtcStage(linkedUpload.ctc.stage)
			: clientStatusFromAppointment(appointment, {
					notarizationComplete: linkedUpload?.notarizationComplete,
				}),
		notarizationType: appointment.notarizationType,
		notes: notes || null,
		viewerIsGuestInvitee: appointment.viewerIsGuestInvitee === true,
		viewerInviteRole:
			appointment.viewerInviteRole === "principal" || appointment.viewerInviteRole === "witness"
				? appointment.viewerInviteRole
				: null,
	}
}

function rowFromUpload(upload: DocumentReviewRequest): ClientTransactionRow | null {
	const status = upload.ctc
		? clientStatusFromCtcStage(upload.ctc.stage)
		: (clientStatusFromUpload(upload.status) ?? "scheduled")
	// Do not drop approved uploads here. buildClientTransactionRows already skips an upload
	// when its linked appointment is in the list; if that appointment is staging-excluded or
	// outside the page window, hiding the upload too makes the booking vanish from Transactions.
	const notes = [upload.note, upload.quoteNotes]
		.map(part => part?.trim())
		.filter(Boolean)
		.join("\n\n")
	// Pending/open bookings may carry an estimate on quoteFeePhp (e.g. consultation duration).
	// Only show Amount after the ENP finalizes the quote (quote_sent).
	const amountFinalized = upload.status === "quote_sent"
	const amountPhp = amountFinalized
		? typeof upload.quoteTotalPhp === "number"
			? upload.quoteTotalPhp
			: typeof upload.quoteFeePhp === "number"
				? upload.quoteFeePhp
				: null
		: null
	return {
		id: `upload:${upload.id}`,
		source: "upload",
		appointment: null,
		uploadId: upload.id,
		title: upload.title,
		reference: clientTransactionReference(upload.id),
		kind: clientTransactionKind(upload),
		sessionMode: upload.sessionMode ?? null,
		enpName:
			upload.enpName?.trim() || (status === "cancelled" ? "Unassigned" : "Waiting for a notary"),
		start: uploadStart(upload),
		viewerIsGuestInvitee: false,
		viewerInviteRole: null,
		isPublicPoolUpload: !upload.directEnpUserId && upload.initiatedBy !== "enp",
		hasAssignedEnp: Boolean(upload.enpId),
		amountPhp,
		status,
		notarizationType: upload.notarizationType,
		notes: notes || null,
	}
}

/** Appointments first, then uploads that are not already represented by one of those appointments. */
export function buildClientTransactionRows(
	appointments: Appointment[],
	uploads: DocumentReviewRequest[]
): ClientTransactionRow[] {
	const appointmentIds = new Set(appointments.map(appointment => appointment.id))
	const uploadByAppointmentId = new Map<string, DocumentReviewRequest>()
	for (const upload of uploads) {
		const linkedId = upload.approvedAppointmentId?.trim()
		if (linkedId && !uploadByAppointmentId.has(linkedId)) {
			uploadByAppointmentId.set(linkedId, upload)
		}
		// RON-128: a CTC's quote appointment carries its stage before the copy is certified.
		const ctcQuoteId = upload.ctc ? upload.quoteAppointmentId?.trim() : undefined
		if (ctcQuoteId && !uploadByAppointmentId.has(ctcQuoteId)) {
			uploadByAppointmentId.set(ctcQuoteId, upload)
		}
	}
	const rows = appointments
		.filter(appointment => !isSyntheticClientTransactionTitle(appointment.title))
		.map(appointment =>
			rowFromAppointment(appointment, uploadByAppointmentId.get(appointment.id) ?? null)
		)
	for (const upload of uploads) {
		if (isSyntheticClientTransactionTitle(upload.title)) continue
		const linked = [
			upload.approvedAppointmentId,
			upload.quoteAppointmentId,
			...(upload.childAppointmentIds ?? []),
		].filter((id): id is string => Boolean(id))
		if (linked.some(id => appointmentIds.has(id))) continue
		const row = rowFromUpload(upload)
		if (row) rows.push(row)
	}
	rows.sort((a, b) => {
		if (a.start && b.start) return b.start.getTime() - a.start.getTime()
		if (a.start) return -1
		if (b.start) return 1
		return a.title.localeCompare(b.title)
	})
	return rows
}

export function clientTransactionsLocation(params: URLSearchParams): {
	tab: ClientTransactionTab
	view: ClientTransactionsView
} {
	const service = params.get("service")
	const tabParam = params.get("tab")
	const viewParam = params.get("view")

	let tab: ClientTransactionTab = "all"
	if (tabParam === "find-lawyer") tab = "find-lawyer"
	else if (tabParam === "find-notary") tab = "find-notary"
	else if (service === "notarization" || tabParam === "uploads") tab = "notarization"
	else if (service === "consultation" || tabParam === "consultations") tab = "consultation"

	const view: ClientTransactionsView =
		tab === "find-lawyer" || tab === "find-notary"
			? "list"
			: viewParam === "calendar"
				? "calendar"
				: viewParam === "signing" || tabParam === "ien-signing"
					? "signing"
					: "list"

	return { tab, view }
}

export function clientTransactionsSearch(location: {
	tab: ClientTransactionTab
	view: ClientTransactionsView
}): string {
	if (location.tab === "find-lawyer" || location.tab === "find-notary") {
		return `tab=${location.tab}`
	}
	const params = new URLSearchParams()
	if (location.tab !== "all") params.set("service", location.tab)
	if (location.view !== "list") params.set("view", location.view)
	return params.toString()
}

function matchesQuery(row: ClientTransactionRow, query: string): boolean {
	const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean)
	if (terms.length === 0) return true
	const when = row.start
		? `${row.start.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} ${row.start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`
		: ""
	const haystack = [row.title, row.enpName, row.reference, when].join(" ").toLocaleLowerCase()
	return terms.every(term => haystack.includes(term))
}

function matchesDate(row: ClientTransactionRow, date: ClientDateFilter, now: Date): boolean {
	if (date === "all") return true
	if (!row.start) return false
	if (date === "upcoming") return row.start.getTime() >= now.getTime()
	if (date === "past") return row.start.getTime() < now.getTime()
	const range =
		date === "week"
			? { start: startOfWeek(now), end: endOfWeek(now) }
			: { start: startOfMonth(now), end: endOfMonth(now) }
	return isWithinInterval(row.start, range)
}

/**
 * Whether a row belongs under a service tab.
 *
 * The tabs are services; `kind` is not, because `ren` is a *mode* of notarization sharing the
 * union with the two services. Comparing `row.kind !== tab` therefore dropped every remote
 * notarization from the Notarizations tab — they were listed under All Transactions and
 * nowhere else. Stated once here so the two axes cannot be confused again.
 */
function rowMatchesTab(row: ClientTransactionRow, tab: ClientTransactionTab): boolean {
	if (tab === "notarization") return row.kind !== "consultation"
	if (tab === "consultation") return row.kind === "consultation"
	return true
}

/**
 * Whether a row is attended the way the Mode filter asks for.
 *
 * A row with no recorded mode answers only to "All Modes": an unknown mode must not be claimed
 * as a specific one, or the IEN filter would quietly inherit every row the data is silent about.
 *
 * Deliberately not `matchesSessionModeTab` from the notary queue — that one takes a
 * non-nullable `sessionMode`, and widening it to swallow this page's nulls would cost that
 * helper its guarantee for the sake of one line here.
 */
function rowMatchesSessionMode(row: ClientTransactionRow, mode: SessionModeTab): boolean {
	return mode === "all" || row.sessionMode === mode
}

export function filterClientTransactionRows(
	rows: ClientTransactionRow[],
	filters: {
		tab: ClientTransactionTab
		status: ClientTransactionStatus | "all"
		date: ClientDateFilter
		documentType: string
		sessionMode: SessionModeTab
		query: string
		now: Date
	}
): ClientTransactionRow[] {
	return rows.filter(row => {
		if (!rowMatchesTab(row, filters.tab)) return false
		if (!rowMatchesSessionMode(row, filters.sessionMode)) return false
		if (filters.status !== "all" && row.status !== filters.status) return false
		if (filters.documentType === "consultation" && row.kind !== "consultation") return false
		if (
			filters.documentType !== "all" &&
			filters.documentType !== "consultation" &&
			row.notarizationType !== filters.documentType
		) {
			return false
		}
		if (!matchesDate(row, filters.date, filters.now)) return false
		return matchesQuery(row, filters.query)
	})
}
