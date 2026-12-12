import { and, eq, isNotNull, isNull, ne, or, type SQL } from "drizzle-orm"

import { appointments, registryActs } from "@repo/db/schema"

import { MID_SESSION_INCOMPLETE_REASON } from "./registry-act-populate-guard"

export type NotarialBookVisibilityInput = {
	completionStatus: string
	appointmentId: string | null | undefined
	appointmentStatus: string | null | undefined
	incompleteReason?: string | null
}

/**
 * Whether a `registry_acts` row belongs in the Electronic Notarial Book list.
 *
 * Mid-session reserved drafts (incomplete, appointment still live) stay hidden
 * so a quote-paid IEN/REN shell does not appear as a notarized entry. Once the
 * act is completed or voided — or the appointment has ended or been cancelled —
 * it is listed even if the room is still `in_session` or `confirmed`. IEN stays
 * open until the ENP presses Done; REN can remain in session after the last
 * seal. Both used to look like an empty book (Total Acts 0) after signing.
 */
export function isRegistryActVisibleInNotarialBook(input: NotarialBookVisibilityInput): boolean {
	if (input.completionStatus === "completed" || input.completionStatus === "void") {
		return true
	}
	if (input.appointmentStatus === "ended" || input.appointmentStatus === "cancelled") {
		return true
	}
	if (input.appointmentId) return false
	if (input.completionStatus !== "incomplete") return true
	const reason = input.incompleteReason?.trim()
	return Boolean(reason) && reason !== MID_SESSION_INCOMPLETE_REASON
}

/** SQL counterpart of {@link isRegistryActVisibleInNotarialBook}, for list/stats joins. */
export function notarialBookListVisibilityWhere(): SQL | undefined {
	return or(
		eq(registryActs.completionStatus, "completed"),
		eq(registryActs.completionStatus, "void"),
		eq(appointments.status, "ended"),
		eq(appointments.status, "cancelled"),
		and(
			isNull(registryActs.appointmentId),
			or(
				ne(registryActs.completionStatus, "incomplete"),
				and(
					isNotNull(registryActs.incompleteReason),
					ne(registryActs.incompleteReason, MID_SESSION_INCOMPLETE_REASON)
				)
			)
		)
	)
}

/** Total Acts / monthly counts: a completed notarization, any appointment lifecycle state. */
export function notarialBookCompletedVisibilityWhere(): SQL | undefined {
	return eq(registryActs.completionStatus, "completed")
}

/**
 * Post-SQL list filter: cancelled slots and finished notarizations stay visible
 * even when principals are still the "Pending" placeholder.
 */
export function shouldKeepNotarialBookRow(args: {
	completionStatus: string
	appointmentStatus: string | null
	hideUnresolvedStamp: boolean
	pendingPrincipal: boolean
}): boolean {
	if (args.hideUnresolvedStamp) return false
	if (args.appointmentStatus === "cancelled") return true
	if (args.completionStatus === "completed" || args.completionStatus === "void") return true
	return !args.pendingPrincipal
}
