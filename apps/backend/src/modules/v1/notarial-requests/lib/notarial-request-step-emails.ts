import type { NotarialRequestDocumentKind } from "@repo/contracts"

/**
 * Notarial Request (CTC) — who is emailed at each step and which branded PDF rides along.
 * Recipients are the client, the chosen ENP and the Quanby mailboxes (CEO + accounting, from
 * `NOTARIAL_REQUEST_QUANBY_EMAILS`). Never the Supreme Court / ENA mailbox printed on the letter.
 */

export const NOTARIAL_REQUEST_EMAIL_TEMPLATES = [
	"notarial_ctc_received_enp",
	"notarial_ctc_received_client",
	"notarial_ctc_received_quanby",
	"notarial_ctc_enp_agreed_client",
	"notarial_ctc_enp_agreed_quanby",
	"notarial_ctc_fee_updated_client",
	"notarial_ctc_fee_updated_quanby",
	"notarial_ctc_enp_disagreed_quanby",
	"notarial_ctc_payment_submitted_quanby",
	"notarial_ctc_payment_rejected_client",
	"notarial_ctc_payment_confirmed_client",
	"notarial_ctc_approved_client",
	"notarial_ctc_approved_enp",
	"notarial_ctc_declined_client",
	"notarial_ctc_cancelled_enp",
] as const

export type NotarialRequestEmailTemplate = (typeof NOTARIAL_REQUEST_EMAIL_TEMPLATES)[number]

export function isNotarialRequestEmailTemplate(
	value: string
): value is NotarialRequestEmailTemplate {
	return (NOTARIAL_REQUEST_EMAIL_TEMPLATES as readonly string[]).includes(value)
}

export const NOTARIAL_REQUEST_EMAIL_SUBJECTS: Record<NotarialRequestEmailTemplate, string> = {
	notarial_ctc_received_enp: "New Certified True Copy notarial request for your review",
	notarial_ctc_received_client: "We received your Certified True Copy request",
	notarial_ctc_received_quanby: "New Certified True Copy notarial request (copy)",
	notarial_ctc_enp_agreed_client:
		"Acknowledgment of Request and Notice of Processing — please settle the fee",
	notarial_ctc_enp_agreed_quanby: "ENP agreed — Certified True Copy request awaiting payment",
	notarial_ctc_fee_updated_client: "Updated processing fee — Certified True Copy request",
	notarial_ctc_fee_updated_quanby: "ENP changed the processing fee — Certified True Copy request",
	notarial_ctc_enp_disagreed_quanby:
		"ENP disagreed — Certified True Copy request needs your decision",
	notarial_ctc_payment_submitted_quanby: "Payment submitted — Certified True Copy request",
	notarial_ctc_payment_rejected_client: "Your Certified True Copy payment could not be confirmed",
	notarial_ctc_payment_confirmed_client: "Payment confirmed — Certified True Copy request",
	notarial_ctc_approved_client: "Notice of Approval — Certified True Copy",
	notarial_ctc_approved_enp: "Certified True Copy request approved and released",
	notarial_ctc_declined_client: "Notice of Declined Request — Certified True Copy",
	notarial_ctc_cancelled_enp: "A Certified True Copy request was cancelled",
}

export const NOTARIAL_REQUEST_EMAIL_ATTACHMENT: Record<
	NotarialRequestEmailTemplate,
	NotarialRequestDocumentKind | null
> = {
	notarial_ctc_received_enp: "request_letter",
	notarial_ctc_received_client: "request_letter",
	notarial_ctc_received_quanby: "request_letter",
	notarial_ctc_enp_agreed_client: "acknowledgment",
	notarial_ctc_enp_agreed_quanby: "acknowledgment",
	notarial_ctc_fee_updated_client: "acknowledgment",
	notarial_ctc_fee_updated_quanby: null,
	notarial_ctc_enp_disagreed_quanby: null,
	notarial_ctc_payment_submitted_quanby: null,
	notarial_ctc_payment_rejected_client: null,
	notarial_ctc_payment_confirmed_client: null,
	notarial_ctc_approved_client: "approval",
	notarial_ctc_approved_enp: "approval",
	notarial_ctc_declined_client: "denial",
	notarial_ctc_cancelled_enp: null,
}

export type NotarialRequestStep =
	| "submitted"
	| "enp_agreed"
	| "fee_updated"
	| "enp_disagreed"
	| "payment_submitted"
	| "payment_rejected"
	| "payment_confirmed"
	| "approved"
	| "declined"
	| "cancelled"

const STEP_TEMPLATES: Record<
	NotarialRequestStep,
	Array<{ who: "client" | "enp" | "quanby"; template: NotarialRequestEmailTemplate }>
> = {
	submitted: [
		{ who: "enp", template: "notarial_ctc_received_enp" },
		{ who: "client", template: "notarial_ctc_received_client" },
		{ who: "quanby", template: "notarial_ctc_received_quanby" },
	],
	enp_agreed: [
		{ who: "client", template: "notarial_ctc_enp_agreed_client" },
		{ who: "quanby", template: "notarial_ctc_enp_agreed_quanby" },
	],
	fee_updated: [
		{ who: "client", template: "notarial_ctc_fee_updated_client" },
		{ who: "quanby", template: "notarial_ctc_fee_updated_quanby" },
	],
	enp_disagreed: [{ who: "quanby", template: "notarial_ctc_enp_disagreed_quanby" }],
	payment_submitted: [{ who: "quanby", template: "notarial_ctc_payment_submitted_quanby" }],
	payment_rejected: [{ who: "client", template: "notarial_ctc_payment_rejected_client" }],
	payment_confirmed: [{ who: "client", template: "notarial_ctc_payment_confirmed_client" }],
	approved: [
		{ who: "client", template: "notarial_ctc_approved_client" },
		{ who: "enp", template: "notarial_ctc_approved_enp" },
	],
	declined: [{ who: "client", template: "notarial_ctc_declined_client" }],
	cancelled: [{ who: "enp", template: "notarial_ctc_cancelled_enp" }],
}

export const DEFAULT_NOTARIAL_REQUEST_QUANBY_EMAILS = [
	"chrisma@quanbyit.com",
	"accounting@quanbyit.com",
] as const

/** Comma/semicolon separated list from config; falls back to the CEO + accounting mailboxes. */
export function parseQuanbyRecipients(raw: string | null | undefined): string[] {
	const list = (raw ?? "")
		.split(/[,;\s]+/)
		.map(s => s.trim().toLowerCase())
		.filter(s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s))
	return list.length > 0 ? [...new Set(list)] : [...DEFAULT_NOTARIAL_REQUEST_QUANBY_EMAILS]
}

export type NotarialRequestStepContext = {
	requestId: string
	referenceNo: string
	requesterName: string
	enpName: string
	entryNumber: string
	clientEmail: string | null
	enpEmail: string | null
	quanbyEmails: string[]
	appUrl: string
	note?: string | null
	/** The ENP-set processing fee in whole PHP (0 or missing when not set). */
	feePhp?: number | null
}

export type NotarialRequestEmailMessage = {
	to: string
	template: NotarialRequestEmailTemplate
	vars: Record<string, string>
	attachment: NotarialRequestDocumentKind | null
}

export function notarialRequestStepEmails(
	step: NotarialRequestStep,
	ctx: NotarialRequestStepContext
): NotarialRequestEmailMessage[] {
	const base = ctx.appUrl.replace(/\/$/, "")
	const vars = {
		referenceNo: ctx.referenceNo,
		requesterName: ctx.requesterName,
		enpName: ctx.enpName,
		entryNumber: ctx.entryNumber,
		note: ctx.note?.trim() ?? "",
		fee: ctx.feePhp && ctx.feePhp > 0 ? `PHP ${ctx.feePhp.toFixed(2)}` : "",
	}
	const out: NotarialRequestEmailMessage[] = []
	for (const { who, template } of STEP_TEMPLATES[step]) {
		const link =
			who === "quanby"
				? `${base}/admin/notarial-requests?request=${encodeURIComponent(ctx.requestId)}`
				: `${base}/notarial-request/${encodeURIComponent(ctx.requestId)}`
		const recipients =
			who === "client" ? [ctx.clientEmail] : who === "enp" ? [ctx.enpEmail] : ctx.quanbyEmails
		for (const to of recipients) {
			if (!to) continue
			out.push({
				to,
				template,
				vars: { ...vars, link },
				attachment: NOTARIAL_REQUEST_EMAIL_ATTACHMENT[template],
			})
		}
	}
	return out
}
