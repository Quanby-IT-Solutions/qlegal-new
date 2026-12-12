import type { NotarialLetterDocument } from "@repo/contracts"

import {
	NOTARIAL_RECORD_EMAIL_SUBJECTS,
	type NotarialRecordEmailTemplate,
} from "@/modules/v1/notarial-record-requests/lib/notarial-record-step-emails"

import { renderLetterEmailShell } from "./ctc-notice-templates"
import type { RenderedEmail } from "./transactional-templates"

/**
 * RON-148 — Inspection and Reproduction emails. Same branded shell as the RON-140 / RON-153 CTC
 * emails. Notice emails carry the notice itself as the body (`vars.document`, the same block model
 * as the attached PDF); step emails are a short summary with a link to the request page.
 */

type Vars = Record<string, string>

const INTROS: Record<NotarialRecordEmailTemplate, string> = {
	notarial_inspection_received_enp:
		"A principal asked to inspect an entry in your Electronic Notarial Book. Their signed request is attached. Open the request to review it.",
	notarial_inspection_received_principal:
		"We received your inspection request and sent it to the notary who notarized your document. Your signed request is attached.",
	notarial_reproduction_received_enp:
		"A principal asked for a reproduction, copy and verification of an entry in your Electronic Notarial Book. Their signed request is attached. Open the request to accept or review it.",
	notarial_reproduction_received_principal:
		"We received your reproduction request and sent it to the notary who notarized your document. Your signed request is attached.",
	notarial_inspection_pending_requirements:
		"Your notary needs more information before they can decide on your inspection request. Upload what is listed below from your request page.",
	notarial_inspection_approved:
		"Your inspection request has been approved. The Notice of Approval with your inspection schedule is below and attached as a PDF. Please confirm your attendance from your request page.",
	notarial_inspection_rescheduled:
		"Your inspection has been rescheduled. The updated Notice of Approval is below and attached as a PDF. Please confirm your attendance again.",
	notarial_inspection_declined:
		"Your inspection request has been declined. The Notice of Denial is below and attached as a PDF.",
	notarial_inspection_attendance_confirmed:
		"The requesting party confirmed they will attend the scheduled inspection.",
	notarial_inspection_completed:
		"Your inspection has been recorded as complete. Any copy your notary provided is available on your request page.",
	notarial_inspection_no_show:
		"Your notary marked your scheduled inspection as a no-show because the requesting party did not attend. If you still need to inspect the record, you may need to file a new inspection request from Notarized.",
	notarial_reproduction_returned:
		"Your notary returned your reproduction request without accepting it. No charge was made. The reason is below. You can file a new request from Notarized once the issue is addressed.",
	notarial_inspection_fee_quote:
		"Your notary set a fee for your inspection request. Open your request to review and pay it, then upload your proof of payment.",
	notarial_inspection_payment_confirmed:
		"Your payment for the inspection request is confirmed. Your notary will now schedule the inspection.",
	notarial_reproduction_accepted:
		"Your notary accepted your reproduction request for processing. The Acknowledgment and Acceptance is below and attached as a PDF.",
	notarial_reproduction_fee_quote:
		"Your notary set a processing fee for your reproduction request. Open your request to review and pay it.",
	notarial_reproduction_payment_confirmed:
		"Your payment for the reproduction request is confirmed. Your notary will now verify the record.",
	notarial_reproduction_approved:
		"Your reproduction request has been approved. The Notice of Approval is below and attached as a PDF.",
	notarial_reproduction_unable_to_verify:
		"Your notary was unable to verify the record from the details provided. The notice below lists what is needed. You can submit more information from your request page.",
	notarial_reproduction_released:
		"Your reproduction copy has been released. Download it from your request page.",
}

function stepDocument(template: NotarialRecordEmailTemplate, vars: Vars): NotarialLetterDocument {
	const subject =
		`${NOTARIAL_RECORD_EMAIL_SUBJECTS[template]} ${vars.referenceNo?.trim() || ""}`.trim()
	const rows = [
		{ label: "Request Reference No.", value: vars.referenceNo?.trim() || "—" },
		{ label: "Document", value: vars.documentTitle?.trim() || "—" },
		{ label: "Requesting Party", value: vars.principalName?.trim() || "—" },
	]
	const fee = Number(vars.feePhp)
	if (Number.isFinite(fee) && fee > 0)
		rows.push({ label: "ENP processing fee", value: `PHP ${fee.toLocaleString("en-PH")}` })
	const blocks: NotarialLetterDocument["blocks"] = [
		{ type: "title", text: NOTARIAL_RECORD_EMAIL_SUBJECTS[template].toUpperCase() },
		{ type: "rows", rows },
	]
	if (template === "notarial_inspection_pending_requirements") {
		blocks.push({ type: "heading", text: "Additional requirements" })
		blocks.push({ type: "para", text: vars.missing?.trim() || "—" })
	}
	// RON-159: the ENP's reason (returned) or note (no-show).
	if (template === "notarial_reproduction_returned") {
		blocks.push({ type: "heading", text: "Reason for returning" })
		blocks.push({ type: "para", text: vars.missing?.trim() || "—" })
	}
	if (template === "notarial_inspection_no_show" && vars.missing?.trim()) {
		blocks.push({ type: "heading", text: "Note from the notary" })
		blocks.push({ type: "para", text: vars.missing.trim() })
	}
	return { title: NOTARIAL_RECORD_EMAIL_SUBJECTS[template], subject, blocks }
}

function parseDocument(raw: string | undefined): NotarialLetterDocument | null {
	if (!raw?.trim()) return null
	try {
		const doc = JSON.parse(raw) as NotarialLetterDocument
		return Array.isArray(doc?.blocks) ? doc : null
	} catch {
		return null
	}
}

export function renderNotarialRecordEmail(
	template: NotarialRecordEmailTemplate,
	vars: Vars
): RenderedEmail {
	// Notice emails show the notice itself (same model as the attached PDF); fall back to a summary.
	const doc = parseDocument(vars.document) ?? stepDocument(template, vars)
	return renderLetterEmailShell(doc, vars, INTROS[template])
}
