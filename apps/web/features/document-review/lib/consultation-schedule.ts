import { formatConsultationDurationLabel } from "@repo/contracts"

export const CONSULTATION_SCHEDULE_TIME_ZONE = "Asia/Manila"
/** Asia/Manila has no DST — a fixed offset keeps conversions deterministic. */
const MANILA_UTC_OFFSET = "+08:00"
export const CONSULTATION_TIME_STEP_MINUTES = 30

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^\d{2}:\d{2}$/

/** `YYYY-MM-DD` + `HH:mm` (Manila wall clock) → UTC ISO string, or null when incomplete/invalid. */
export function toManilaIso(date: string, time: string): string | null {
	if (!DATE_RE.test(date) || !TIME_RE.test(time)) return null
	const parsed = new Date(`${date}T${time}:00${MANILA_UTC_OFFSET}`)
	return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

/** UTC ISO → Manila `{ date: YYYY-MM-DD, time: HH:mm }` for prefilling date/time inputs. */
export function splitManilaIso(iso: string | null | undefined): { date: string; time: string } {
	if (!iso) return { date: "", time: "" }
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return { date: "", time: "" }
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone: CONSULTATION_SCHEDULE_TIME_ZONE,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).formatToParts(d)
	const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? ""
	return {
		date: `${get("year")}-${get("month")}-${get("day")}`,
		time: `${get("hour")}:${get("minute")}`,
	}
}

/** Today's Manila date as `YYYY-MM-DD` (for date input `min`). */
export function manilaTodayDateKey(now: Date = new Date()): string {
	return splitManilaIso(now.toISOString()).date
}

export function isFutureSlot(iso: string | null | undefined, now: number = Date.now()): boolean {
	if (!iso) return false
	const time = Date.parse(iso)
	return !Number.isNaN(time) && time > now
}

/**
 * Whether Book Consultation still has to ask "When should we meet?".
 *
 * Find a Lawyer already makes the client pick a time, and it reaches the form as `prefilledIso`
 * (the `scheduledAt` link parameter), so the picker stays hidden and that time is sent as the
 * requested time. It comes back only when there is nothing usable to send: no pre-chosen time
 * (a direct invite link, a form opened without Find a Lawyer), the pre-chosen time has since
 * passed, or the server rejected the slot (`slotError`) so the client has to pick another.
 */
export function shouldShowConsultationSchedulePicker(args: {
	prefilledIso: string | null | undefined
	slotIso: string | null | undefined
	slotError?: string | null
	now?: number
}): boolean {
	if (args.slotError) return true
	if (!args.prefilledIso?.trim()) return true
	return !isFutureSlot(args.slotIso, args.now)
}

/** "Thu, Oct 8 · 2:00 PM" (+ " · 1 hour" when a duration is given), in Manila time. */
export function formatConsultationSchedule(iso: string, durationMinutes?: number | null): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	const day = new Intl.DateTimeFormat("en-PH", {
		timeZone: CONSULTATION_SCHEDULE_TIME_ZONE,
		weekday: "short",
		month: "short",
		day: "numeric",
	}).format(d)
	const time = new Intl.DateTimeFormat("en-PH", {
		timeZone: CONSULTATION_SCHEDULE_TIME_ZONE,
		hour: "numeric",
		minute: "2-digit",
	}).format(d)
	const base = `${day} · ${time}`
	return typeof durationMinutes === "number" && durationMinutes > 0
		? `${base} · ${formatConsultationDurationLabel(durationMinutes)}`
		: base
}

export interface ConsultationScheduleDisplay {
	/** Time to headline (requested before a quote; quoted meeting time after). */
	headlineIso: string
	kind: "requested" | "quoted"
	/** Client's original request when the lawyer quoted a different time. */
	changedFromIso: string | null
}

/** Pre-approval consultation schedule summary; null when there is nothing to show. */
export function resolveConsultationScheduleDisplay(request: {
	appointmentPurpose?: string | null
	status: string
	proposedSlots?: string[] | null
	quoteScheduledAt?: string | null
}): ConsultationScheduleDisplay | null {
	if ((request.appointmentPurpose ?? "notarization") !== "consultation") return null
	const requested = request.proposedSlots?.find(iso => !Number.isNaN(Date.parse(iso))) ?? null
	if (request.status === "quote_sent" && request.quoteScheduledAt) {
		return {
			headlineIso: request.quoteScheduledAt,
			kind: "quoted",
			changedFromIso:
				requested && !isSameSlot(requested, request.quoteScheduledAt) ? requested : null,
		}
	}
	if (
		(request.status === "open" ||
			request.status === "pending" ||
			request.status === "quote_sent") &&
		requested
	) {
		return { headlineIso: requested, kind: "requested", changedFromIso: null }
	}
	return null
}

/** True when both timestamps resolve to the same instant (ignores ISO formatting differences). */
export function isSameSlot(a: string | null | undefined, b: string | null | undefined): boolean {
	if (!a || !b) return false
	const ta = Date.parse(a)
	const tb = Date.parse(b)
	return !Number.isNaN(ta) && ta === tb
}

export function resolveConsultationTimeDecision(
	clientSlot: string | null | undefined,
	enpSlot: string | null | undefined
): {
	clientTimeDecision: "accept_client_time" | "propose_another_time" | "no_client_time"
	reviewerProposedSlot?: string
} {
	if (!clientSlot || !enpSlot) return { clientTimeDecision: "no_client_time" }
	if (clientSlot && !isSameSlot(clientSlot, enpSlot)) {
		return {
			clientTimeDecision: "propose_another_time",
			reviewerProposedSlot: enpSlot,
		}
	}
	return { clientTimeDecision: "accept_client_time" }
}
