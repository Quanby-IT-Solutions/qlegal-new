import type { LetterDocument } from "./ctc-letters"

/**
 * RON-153 — who is emailed at each Certified True Copy step, and what it says. Routing is the
 * originating ENP and the principal only (secretaries get in-app notices, never these emails).
 */

export type CtcStepEmailTemplate =
	| "ctc_request_received_enp"
	| "ctc_request_received_principal"
	| "ctc_quote_sent"
	| "ctc_paid_ready_enp"

export type CtcStep = "submitted" | "quote_sent" | "paid_ready"

export type CtcStepEmail = { to: string; template: CtcStepEmailTemplate; vars: Record<string, string> }

export type CtcStepContext = {
	reviewId: string
	referenceNo: string
	documentTitle: string
	principalName: string
	principalEmail: string | null
	enpEmail: string | null
	feePhp?: number | null
	appUrl: string
}

export function ctcRequestUrl(appUrl: string, reviewId: string): string {
	return `${appUrl.replace(/\/$/, "")}/upload-document/${reviewId}`
}

export function ctcStepEmails(step: CtcStep, ctx: CtcStepContext): CtcStepEmail[] {
	const vars = {
		referenceNo: ctx.referenceNo,
		documentTitle: ctx.documentTitle,
		principalName: ctx.principalName,
		reviewUrl: ctcRequestUrl(ctx.appUrl, ctx.reviewId),
		...(typeof ctx.feePhp === "number" ? { feePhp: String(ctx.feePhp) } : {}),
	}
	const out: CtcStepEmail[] = []
	const enp = ctx.enpEmail?.trim()
	const principal = ctx.principalEmail?.trim()
	if (step === "submitted") {
		if (enp) out.push({ to: enp, template: "ctc_request_received_enp", vars })
		if (principal) out.push({ to: principal, template: "ctc_request_received_principal", vars })
	} else if (step === "quote_sent") {
		if (principal) out.push({ to: principal, template: "ctc_quote_sent", vars })
	} else if (step === "paid_ready") {
		if (enp) out.push({ to: enp, template: "ctc_paid_ready_enp", vars })
	}
	return out
}

function feeLabel(raw: string | undefined): string {
	const fee = Number(raw)
	return Number.isFinite(fee) && fee > 0 ? `PHP ${fee.toLocaleString("en-PH")}` : "—"
}

/** The email body, as a letter document so it shares the CTC letter rendering. */
export function ctcStepEmailDocument(
	template: CtcStepEmailTemplate,
	vars: Record<string, string>
): { doc: LetterDocument; intro: string } {
	const ref = vars.referenceNo?.trim() || "—"
	const rows = [
		{ label: "Request Reference No.", value: ref },
		{ label: "Document", value: vars.documentTitle?.trim() || "—" },
		{ label: "Requesting Party", value: vars.principalName?.trim() || "—" },
	]
	switch (template) {
		case "ctc_request_received_enp":
			return {
				intro: `A principal asked you for a Certified True Copy of a record in your Electronic Notarial Book (${ref}).`,
				doc: {
					title: "NEW CERTIFIED TRUE COPY REQUEST",
					subject: `New Certified True Copy request ${ref}`,
					blocks: [
						{ type: "title", text: "NEW CERTIFIED TRUE COPY REQUEST" },
						{ type: "rows", rows },
						{
							type: "para",
							text: "Review the signed Copy Request letter and the supporting files, then approve or deny the request with the official letter.",
						},
					],
				},
			}
		case "ctc_request_received_principal":
			return {
				intro: `We received your Certified True Copy request ${ref}.`,
				doc: {
					title: "CERTIFIED TRUE COPY REQUEST RECEIVED",
					subject: `We received your Certified True Copy request ${ref}`,
					blocks: [
						{ type: "title", text: "CERTIFIED TRUE COPY REQUEST RECEIVED" },
						{ type: "rows", rows },
						{
							type: "para",
							text: "The notary who notarized the record will review your request. You will receive the official Approval or Denial letter by email.",
						},
					],
				},
			}
		case "ctc_quote_sent":
			return {
				intro: `Your notary sent the fee for Certified True Copy request ${ref}.`,
				doc: {
					title: "CERTIFIED TRUE COPY FEE",
					subject: `Your Certified True Copy fee quote ${ref}`,
					blocks: [
						{ type: "title", text: "CERTIFIED TRUE COPY FEE" },
						{ type: "rows", rows: [...rows, { label: "Fee", value: feeLabel(vars.feePhp) }] },
						{
							type: "para",
							text: "Open your request to choose an available payment method and pay the fee. For a direct payment, upload the proof and reference number; your notary confirms it before certifying the copy.",
						},
					],
				},
			}
		case "ctc_paid_ready_enp":
			return {
				intro: `Certified True Copy request ${ref} is paid and ready for you to certify.`,
				doc: {
					title: "CERTIFIED TRUE COPY PAID — READY TO CERTIFY",
					subject: `Paid, ready for you to certify ${ref}`,
					blocks: [
						{ type: "title", text: "CERTIFIED TRUE COPY PAID — READY TO CERTIFY" },
						{ type: "rows", rows },
						{
							type: "para",
							text: "Payment is confirmed. Open the request to certify the fresh ENB copy and release it to the principal.",
						},
					],
				},
			}
	}
}
