import type { NotarialLetterDocument } from "@repo/contracts"

import {
	NOTARIAL_REQUEST_EMAIL_SUBJECTS,
	type NotarialRequestEmailTemplate,
} from "@/modules/v1/notarial-requests/lib/notarial-request-step-emails"

import { renderLetterEmailShell } from "./ctc-notice-templates"
import type { RenderedEmail } from "./transactional-templates"

/**
 * Notarial Request (CTC) emails, on the same branded shell as the RON-140 CTC and RON-148
 * notarial record emails: a short summary with a link; the letter itself rides as the PDF.
 */

type Vars = Record<string, string>

const INTROS: Record<NotarialRequestEmailTemplate, string> = {
	notarial_ctc_received_enp:
		"A client asked for a Certified True Copy of an entry in your Electronic Notarial Book. Their signed request letter is attached. Open the request to cross-check it with your ENB entry and agree or disagree.",
	notarial_ctc_received_client:
		"We received your Certified True Copy request and sent it to the Electronic Notary Public you chose. Your signed request letter is attached. You will pay the processing fee only after the ENP agrees.",
	notarial_ctc_received_quanby:
		"A Certified True Copy notarial request was filed. A copy of the signed request letter is attached for your records.",
	notarial_ctc_enp_agreed_client:
		"The Electronic Notary Public agreed to your Certified True Copy request. The Acknowledgment of Request and Notice of Processing is attached. Please settle the processing fee set by the ENP{feeClause} to NotarioPH and submit your proof of payment from your request page.",
	notarial_ctc_enp_agreed_quanby:
		"The Electronic Notary Public agreed to this Certified True Copy request. The client was asked to settle the processing fee set by the ENP{feeClause}.",
	notarial_ctc_fee_updated_client:
		"The Electronic Notary Public changed the processing fee for your Certified True Copy request{feeClause}. The updated Acknowledgment of Request and Notice of Processing is attached. Please settle the updated amount to NotarioPH and submit your proof of payment from your request page.",
	notarial_ctc_fee_updated_quanby:
		"The Electronic Notary Public changed the processing fee for this Certified True Copy request{feeClause}. The client has not paid yet and was sent the updated Acknowledgment.",
	notarial_ctc_enp_disagreed_quanby:
		"The Electronic Notary Public disagreed with this Certified True Copy request. Open it to record the decision and issue the Notice of Declined Request.",
	notarial_ctc_payment_submitted_quanby:
		"The client submitted a payment for this Certified True Copy request. Open it to confirm the payment.",
	notarial_ctc_payment_rejected_client:
		"We could not confirm your payment for the Certified True Copy request. The note below says why. Please submit your payment details again from your request page.",
	notarial_ctc_payment_confirmed_client:
		"Your payment for the Certified True Copy request is confirmed. Please allow approximately fourteen (14) business days for processing.",
	notarial_ctc_approved_client:
		"Your Certified True Copy request has been approved. The Notice of Approval is attached. You can download the released records from your request page.",
	notarial_ctc_approved_enp:
		"The Certified True Copy request you agreed to has been approved and released. The Notice of Approval is attached.",
	notarial_ctc_declined_client:
		"Your Certified True Copy request has been declined. The Notice of Declined Request is attached.",
	notarial_ctc_cancelled_enp:
		"The client cancelled this Certified True Copy request before your decision. No action is needed.",
}

function summaryDocument(
	template: NotarialRequestEmailTemplate,
	vars: Vars
): NotarialLetterDocument {
	const title = NOTARIAL_REQUEST_EMAIL_SUBJECTS[template]
	const blocks: NotarialLetterDocument["blocks"] = [
		{ type: "title", text: title.toUpperCase() },
		{
			type: "rows",
			rows: [
				{ label: "Request Reference No.", value: vars.referenceNo?.trim() || "—" },
				{ label: "Requesting Party", value: vars.requesterName?.trim() || "—" },
				{ label: "Electronic Notary Public", value: vars.enpName?.trim() || "—" },
				{ label: "ENB Document Entry No.", value: vars.entryNumber?.trim() || "—" },
			],
		},
	]
	if (vars.note?.trim()) {
		blocks.push({ type: "heading", text: "Note" })
		blocks.push({ type: "para", text: vars.note.trim() })
	}
	if (vars.link?.trim()) {
		blocks.push({ type: "para", text: `Open the request: ${vars.link.trim()}` })
	}
	return { title, subject: `${title} ${vars.referenceNo?.trim() ?? ""}`.trim(), blocks }
}

export function renderNotarialRequestEmail(
	template: NotarialRequestEmailTemplate,
	vars: Vars
): RenderedEmail {
	const feeClause = vars.fee?.trim() ? ` of ${vars.fee.trim()}` : ""
	return renderLetterEmailShell(
		summaryDocument(template, vars),
		vars,
		INTROS[template].replaceAll("{feeClause}", feeClause)
	)
}
