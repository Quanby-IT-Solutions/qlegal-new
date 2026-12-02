import {
	notarialRecordDocumentFilename,
	type NotarialRecordDocumentKind,
	type NotarialRecordRequestKind,
} from "@repo/contracts"

/**
 * RON-148 — who is emailed at each Inspection / Reproduction step, and which branded PDF rides
 * along. Routing is the principal and the originating ENP only: never accounting, the CEO
 * account, the ENP pool, or the Template B "THROUGH" mailbox.
 */

export const NOTARIAL_RECORD_EMAIL_TEMPLATES = [
	"notarial_inspection_received_enp",
	"notarial_inspection_received_principal",
	"notarial_reproduction_received_enp",
	"notarial_reproduction_received_principal",
	"notarial_inspection_pending_requirements",
	"notarial_inspection_approved",
	"notarial_inspection_rescheduled",
	"notarial_inspection_declined",
	"notarial_inspection_attendance_confirmed",
	"notarial_inspection_completed",
	"notarial_inspection_fee_quote",
	"notarial_inspection_payment_confirmed",
	"notarial_inspection_no_show",
	"notarial_reproduction_accepted",
	"notarial_reproduction_returned",
	"notarial_reproduction_fee_quote",
	"notarial_reproduction_payment_confirmed",
	"notarial_reproduction_approved",
	"notarial_reproduction_unable_to_verify",
	"notarial_reproduction_released",
] as const

export type NotarialRecordEmailTemplate = (typeof NOTARIAL_RECORD_EMAIL_TEMPLATES)[number]

export function isNotarialRecordEmailTemplate(value: string): value is NotarialRecordEmailTemplate {
	return (NOTARIAL_RECORD_EMAIL_TEMPLATES as readonly string[]).includes(value)
}

/** The branded PDF each template carries (RON-148 email table). `null` = no attachment. */
export const NOTARIAL_RECORD_EMAIL_ATTACHMENT: Record<
	NotarialRecordEmailTemplate,
	NotarialRecordDocumentKind | null
> = {
	notarial_inspection_received_enp: "inspection_request",
	notarial_inspection_received_principal: "inspection_request",
	notarial_reproduction_received_enp: "reproduction_request",
	notarial_reproduction_received_principal: "reproduction_request",
	notarial_inspection_pending_requirements: null,
	notarial_inspection_approved: "inspection_approval",
	notarial_inspection_rescheduled: "inspection_approval",
	notarial_inspection_declined: "inspection_denial",
	notarial_inspection_attendance_confirmed: null,
	notarial_inspection_completed: null,
	notarial_inspection_fee_quote: null,
	notarial_inspection_payment_confirmed: null,
	notarial_inspection_no_show: null,
	notarial_reproduction_accepted: "reproduction_acknowledgment",
	notarial_reproduction_returned: null,
	notarial_reproduction_fee_quote: null,
	notarial_reproduction_payment_confirmed: null,
	notarial_reproduction_approved: "reproduction_approval",
	notarial_reproduction_unable_to_verify: "reproduction_unable_to_verify",
	notarial_reproduction_released: null,
}

export const NOTARIAL_RECORD_EMAIL_SUBJECTS: Record<NotarialRecordEmailTemplate, string> = {
	notarial_inspection_received_enp: "New inspection request for your Electronic Notarial Book",
	notarial_inspection_received_principal: "We received your inspection request",
	notarial_reproduction_received_enp: "New reproduction request for your Electronic Notarial Book",
	notarial_reproduction_received_principal: "We received your reproduction request",
	notarial_inspection_pending_requirements: "Your inspection request needs more information",
	notarial_inspection_approved: "Notice of Approval — Inspection request",
	notarial_inspection_rescheduled: "Updated Notice of Approval — Inspection request",
	notarial_inspection_declined: "Notice of Denial — Inspection request",
	notarial_inspection_attendance_confirmed: "Inspection attendance confirmed",
	notarial_inspection_completed: "Your inspection is complete",
	notarial_inspection_fee_quote: "Your inspection request fee",
	notarial_inspection_payment_confirmed: "Payment confirmed — Inspection request",
	notarial_inspection_no_show: "Inspection marked as no-show",
	notarial_reproduction_returned: "Your reproduction request was returned",
	notarial_reproduction_accepted: "Acknowledgment and Acceptance — Reproduction request",
	notarial_reproduction_fee_quote: "Your reproduction request fee",
	notarial_reproduction_payment_confirmed: "Payment confirmed — Reproduction request",
	notarial_reproduction_approved: "Notice of Approval — Reproduction request",
	notarial_reproduction_unable_to_verify: "Notice of Unable to Verify — Reproduction request",
	notarial_reproduction_released: "Your reproduction copy is ready",
}

export type NotarialRecordStep =
	| "submitted"
	| "pending_requirements"
	| "inspection_approved"
	| "inspection_rescheduled"
	| "inspection_declined"
	| "attendance_confirmed"
	| "inspection_completed"
	| "reproduction_accepted"
	| "fee_quote_sent"
	| "payment_confirmed"
	| "reproduction_approved"
	| "reproduction_unable_to_verify"
	| "reproduction_released"
	// RON-159
	| "reproduction_returned"
	| "inspection_no_show"

export type NotarialRecordStepContext = {
	kind: NotarialRecordRequestKind
	requestId: string
	referenceNo: string
	documentTitle: string
	principalName: string
	principalEmail: string | null
	enpEmail: string | null
	appUrl: string
	feePhp?: number | null
	/** Pending requirements: what is missing; returned / no-show: the ENP's reason or note. */
	missing?: string | null
}

export type NotarialRecordStepEmail = {
	to: string
	template: NotarialRecordEmailTemplate
	vars: Record<string, string>
	attachment: NotarialRecordDocumentKind | null
}

export function notarialRecordRequestUrl(appUrl: string, requestId: string): string {
	return `${appUrl.replace(/\/$/, "")}/notarized/requests/${requestId}`
}

export function notarialRecordAttachmentFilename(
	template: NotarialRecordEmailTemplate,
	referenceNo: string
): string | null {
	const kind = NOTARIAL_RECORD_EMAIL_ATTACHMENT[template]
	return kind ? notarialRecordDocumentFilename(kind, referenceNo) : null
}

export function notarialRecordStepEmails(
	step: NotarialRecordStep,
	ctx: NotarialRecordStepContext
): NotarialRecordStepEmail[] {
	const vars: Record<string, string> = {
		kind: ctx.kind,
		referenceNo: ctx.referenceNo,
		documentTitle: ctx.documentTitle,
		principalName: ctx.principalName,
		reviewUrl: notarialRecordRequestUrl(ctx.appUrl, ctx.requestId),
		...(typeof ctx.feePhp === "number" ? { feePhp: String(ctx.feePhp) } : {}),
		...(ctx.missing?.trim() ? { missing: ctx.missing.trim() } : {}),
	}
	const enp = ctx.enpEmail?.trim() || null
	const principal = ctx.principalEmail?.trim() || null
	const out: NotarialRecordStepEmail[] = []
	const push = (to: string | null, template: NotarialRecordEmailTemplate) => {
		if (to) out.push({ to, template, vars, attachment: NOTARIAL_RECORD_EMAIL_ATTACHMENT[template] })
	}
	const inspection = ctx.kind === "inspection"
	switch (step) {
		case "submitted":
			push(
				principal,
				inspection
					? "notarial_inspection_received_principal"
					: "notarial_reproduction_received_principal"
			)
			push(
				enp,
				inspection ? "notarial_inspection_received_enp" : "notarial_reproduction_received_enp"
			)
			break
		case "pending_requirements":
			push(principal, "notarial_inspection_pending_requirements")
			break
		case "inspection_approved":
			push(principal, "notarial_inspection_approved")
			break
		case "inspection_rescheduled":
			push(principal, "notarial_inspection_rescheduled")
			break
		case "inspection_declined":
			push(principal, "notarial_inspection_declined")
			break
		case "attendance_confirmed":
			push(enp, "notarial_inspection_attendance_confirmed")
			break
		case "inspection_completed":
			push(principal, "notarial_inspection_completed")
			break
		case "reproduction_accepted":
			push(principal, "notarial_reproduction_accepted")
			break
		case "fee_quote_sent":
			push(
				principal,
				inspection ? "notarial_inspection_fee_quote" : "notarial_reproduction_fee_quote"
			)
			break
		case "payment_confirmed":
			push(
				principal,
				inspection
					? "notarial_inspection_payment_confirmed"
					: "notarial_reproduction_payment_confirmed"
			)
			break
		case "reproduction_approved":
			push(principal, "notarial_reproduction_approved")
			break
		case "reproduction_unable_to_verify":
			push(principal, "notarial_reproduction_unable_to_verify")
			break
		case "reproduction_released":
			push(principal, "notarial_reproduction_released")
			break
		case "reproduction_returned":
			push(principal, "notarial_reproduction_returned")
			break
		case "inspection_no_show":
			push(principal, "notarial_inspection_no_show")
			break
	}
	return out
}
