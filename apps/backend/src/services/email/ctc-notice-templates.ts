import { emailPalette } from "@/common/brand/brand"
import { currentBrand } from "@/common/brand/brand-context"

import type { RenderedEmail } from "./transactional-templates"

/**
 * RON-125 — Certified True Copy (CTC) Notice of Approval / Notice of Denial.
 *
 * Adapted from the client-provided third-party ENB inspection / reproduction notices: the
 * inspection schedule and inspection-only conditions are dropped; the request details, the
 * disclaimer and the ENP signature block are kept. Rows with no value are omitted so a notice
 * never reaches a client with a `[placeholder]` in it.
 */

type Vars = Record<string, string>

export type CtcNoticeTemplate = "ctc_request_approved" | "ctc_request_denied"

export const CTC_NOTICE_SUBTITLE =
	"Request for Certified True Copy of Entry in the Electronic Notarial Book (ENB)"

type Section = {
	title: string
	paragraphs?: string[]
	rows?: Array<{ label: string; value: string }>
	bullets?: string[]
}

function escapeHtml(input: string): string {
	return input
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;")
}

function v(vars: Vars, key: string): string {
	return String(vars[key] ?? "").trim()
}

function present(rows: Array<{ label: string; value: string }>) {
	return rows.filter(row => row.value.trim().length > 0)
}

function requestDetailsRows(vars: Vars) {
	return present([
		{ label: "Requesting Party", value: v(vars, "requesterName") },
		{ label: "Electronic Notary Public", value: v(vars, "enpName") },
		{ label: "Commission Number", value: v(vars, "commissionNo") },
		{ label: "Date of Notarization", value: v(vars, "dateOfNotarization") },
		{ label: "ENB Entry Number", value: v(vars, "enbEntryNo") },
		{ label: "Document Title/Type", value: v(vars, "documentTitle") },
		{ label: "Original Notarization Mode", value: v(vars, "notarizationMode") },
	])
}

function headerRows(vars: Vars) {
	return present([
		{ label: "Date", value: v(vars, "noticeDate") },
		{ label: "Request Reference No.", value: v(vars, "referenceNo") },
		{ label: "To", value: v(vars, "requesterName") },
		{ label: "Company/Organization", value: v(vars, "company") },
		{ label: "Email Address", value: v(vars, "requesterEmail") },
	])
}

function signatureLines(vars: Vars, closing: Array<{ label: string; value: string }>): string[] {
	const brand = currentBrand()
	return [
		"Respectfully,",
		v(vars, "enpName"),
		"Electronic Notary Public",
		...(v(vars, "commissionNo") ? [`Commission No.: ${v(vars, "commissionNo")}`] : []),
		...(v(vars, "enpContact") ? [v(vars, "enpContact")] : []),
		brand.name,
		...present(closing).map(row => `${row.label}: ${row.value}`),
	]
}

function renderNotice(args: {
	subject: string
	heading: string
	vars: Vars
	salutation: string
	opening: string[]
	sections: Section[]
	closingNote?: string
	signature: string[]
	cta?: { label: string; url: string }
}): RenderedEmail {
	const palette = emailPalette(currentBrand())
	const header = headerRows(args.vars)
	const year = new Date().getFullYear()

	const text = [
		args.heading,
		CTC_NOTICE_SUBTITLE,
		"",
		...header.map(row => `${row.label}: ${row.value}`),
		"",
		args.salutation,
		...args.opening,
		...args.sections.flatMap((section, index) => [
			"",
			`${index + 1}. ${section.title}`,
			...(section.paragraphs ?? []),
			...(section.rows ?? []).map(row => `${row.label}: ${row.value}`),
			...(section.bullets ?? []).map(bullet => `- ${bullet}`),
		]),
		...(args.closingNote ? ["", args.closingNote] : []),
		"",
		...args.signature,
		...(args.cta ? ["", `${args.cta.label}: ${args.cta.url}`] : []),
		"",
		`© ${year} ${currentBrand().operator}. All rights reserved.`,
	].join("\n")

	const p = (body: string) =>
		`<p style="margin:0 0 10px;font-size:14px;line-height:1.7;color:${palette.muted};">${escapeHtml(body)}</p>`
	const rowsHtml = (rows: Array<{ label: string; value: string }>) =>
		rows
			.map(
				row =>
					`<div style="font-size:14px;line-height:1.9;color:${palette.muted};"><strong style="color:${palette.text};">${escapeHtml(row.label)}:</strong> ${escapeHtml(row.value)}</div>`
			)
			.join("")
	const sectionsHtml = args.sections
		.map(
			(section, index) => `<tr><td style="padding:18px 32px 0;">
        <div style="font-size:15px;font-weight:700;color:${palette.text};margin:0 0 8px;">${index + 1}. ${escapeHtml(section.title)}</div>
        ${(section.paragraphs ?? []).map(p).join("")}
        ${section.rows?.length ? rowsHtml(section.rows) : ""}
        ${
					section.bullets?.length
						? `<ul style="margin:0;padding-left:20px;font-size:14px;line-height:1.7;color:${palette.muted};">${section.bullets
								.map(bullet => `<li>${escapeHtml(bullet)}</li>`)
								.join("")}</ul>`
						: ""
				}
      </td></tr>`
		)
		.join("")

	const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(args.subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:${palette.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${palette.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${palette.bg};padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background:${palette.card};border:1px solid ${palette.border};border-radius:16px;overflow:hidden;">
          <tr><td style="height:5px;background:linear-gradient(90deg,${palette.primary} 0%,${palette.accent} 33%,${palette.secondary} 66%,${palette.hot} 100%);">&nbsp;</td></tr>
          <tr><td style="padding:28px 32px 8px;">
            <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${palette.primary};">${escapeHtml(currentBrand().name)}</div>
            <h1 style="margin:12px 0 4px;font-size:22px;line-height:1.3;">${escapeHtml(args.heading)}</h1>
            <div style="font-size:14px;color:${palette.muted};">${escapeHtml(CTC_NOTICE_SUBTITLE)}</div>
          </td></tr>
          <tr><td style="padding:12px 32px 0;">${rowsHtml(header)}</td></tr>
          <tr><td style="padding:18px 32px 0;">${p(args.salutation)}${args.opening.map(p).join("")}</td></tr>
          ${sectionsHtml}
          ${args.closingNote ? `<tr><td style="padding:14px 32px 0;">${p(args.closingNote)}</td></tr>` : ""}
          <tr><td style="padding:18px 32px 0;font-size:14px;line-height:1.7;color:${palette.text};">${args.signature
						.map(line => `<div>${escapeHtml(line)}</div>`)
						.join("")}</td></tr>
          ${
						args.cta
							? `<tr><td style="padding:22px 32px 0;"><a href="${escapeHtml(args.cta.url)}" style="display:inline-block;background:${palette.primary};color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:10px;">${escapeHtml(args.cta.label)}</a></td></tr>`
							: ""
					}
          <tr><td style="padding:28px 32px;font-size:12px;color:${palette.muted};">© ${year} ${escapeHtml(currentBrand().operator)}. All rights reserved.</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`

	return { subject: args.subject, text, html }
}

export function renderCtcApprovedNotice(vars: Vars, subjectFallback?: string): RenderedEmail {
	const brand = currentBrand()
	const requester = v(vars, "requesterName") || "Requester"
	const reviewUrl = v(vars, "reviewUrl")
	return renderNotice({
		subject: subjectFallback?.trim() || "Notice of Approval — Certified True Copy request",
		heading: "NOTICE OF APPROVAL",
		vars,
		salutation: `Dear ${requester},`,
		opening: [
			"This is to formally inform you that your request for a Certified True Copy of the identified entry or entries in the Electronic Notarial Book (ENB) maintained by the undersigned Electronic Notary Public (ENP) has been APPROVED, subject to the conditions stated in this notice.",
		],
		sections: [
			{ title: "Request Details", rows: requestDetailsRows(vars) },
			{
				title: "Approved Request",
				paragraphs: ["The following request has been approved:"],
				bullets: ["Issuance of a Certified True Copy of the identified ENB entry"],
			},
			{
				title: "Next Steps",
				paragraphs: [
					"Your payment has been received. The ENP will now certify the copy. The certified copy, with its notarial certificate, will be available in your account once the ENP signs it.",
				],
			},
			{
				title: "Conditions",
				paragraphs: [
					"Approval is limited to the specific ENB entry or entries identified in the approved request and is subject to applicable rules and procedures governing electronic notarization.",
				],
				bullets: [
					"The identity and authority of the requesting party or authorized representative shall be verified.",
					"Any copy released shall be limited to the approved scope of the request and applicable access restrictions.",
				],
			},
		],
		closingNote:
			"Please note that approval of this request does not automatically constitute certification of the authenticity, validity, or legal effect of the underlying document, nor does it constitute a separate certification issued by the Supreme Court or the Office of the Electronic Notary Administrator (OENA). Thank you for your cooperation.",
		signature: signatureLines(vars, [
			{ label: "Approved by", value: v(vars, "enpName") },
			{ label: "Date of Approval", value: v(vars, "decisionDate") },
		]),
		cta: reviewUrl ? { label: `View your request on ${brand.shortName}`, url: reviewUrl } : undefined,
	})
}

export function renderCtcDeniedNotice(vars: Vars, subjectFallback?: string): RenderedEmail {
	const brand = currentBrand()
	const requester = v(vars, "requesterName") || "Requester"
	const reasons = v(vars, "denialReasons")
		.split("\n")
		.map(line => line.trim())
		.filter(Boolean)
	const reviewUrl = v(vars, "reviewUrl")
	return renderNotice({
		subject: subjectFallback?.trim() || "Notice of Denial — Certified True Copy request",
		heading: "NOTICE OF DENIAL",
		vars,
		salutation: `Dear ${requester},`,
		opening: [
			"This is in reference to your request for a Certified True Copy of an entry or entries in the Electronic Notarial Book (ENB) maintained by the undersigned Electronic Notary Public (ENP).",
			"Following a review of your application, submitted supporting documents, and the circumstances surrounding the request, we regret to inform you that your request has been DECLINED.",
		],
		sections: [
			{ title: "Request Details", rows: requestDetailsRows(vars) },
			{
				title: "Reason for Denial",
				paragraphs: ["The request is declined for the following reason(s):"],
				bullets: reasons,
			},
			{
				title: "Explanation of Decision",
				paragraphs: [
					v(vars, "explanation"),
					"The decision is based on the information and circumstances reviewed by the undersigned ENP and is limited to this particular request.",
				].filter(Boolean),
			},
			{
				title: "Reconsideration or Resubmission",
				paragraphs: [
					"If applicable, you may submit a new request together with the necessary supporting documents or clarifications addressing the reason(s) stated above.",
					"Any subsequent request shall remain subject to the applicable rules governing certified true copies of ENB entries.",
					"The fee paid for this request is non-refundable.",
				],
			},
		],
		closingNote:
			"Please note that this denial concerns the requested Certified True Copy only. It should not, by itself, be interpreted as a finding that the underlying notarization or document is invalid or that the requested ENB entry does not exist. Thank you for your understanding.",
		signature: signatureLines(vars, [
			{ label: "Decision", value: "DECLINED" },
			{ label: "Date of Decision", value: v(vars, "decisionDate") },
		]),
		cta: reviewUrl ? { label: `View your request on ${brand.shortName}`, url: reviewUrl } : undefined,
	})
}
