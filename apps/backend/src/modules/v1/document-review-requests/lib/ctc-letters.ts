import {
	CTC_COMMISSION_VERIFICATION_LABELS,
	CTC_DENIAL_REASON_DESCRIPTIONS,
	CTC_DENIAL_REASON_LABELS,
	CTC_ENF_NAME,
	CTC_RECORD_FOR_RELEASE_LABELS,
	CTC_RECORD_VERIFICATION_LABELS,
	CtcCommissionVerificationEnum,
	CtcDenialReasonEnum,
	CtcRecordForReleaseEnum,
	CtcRecordVerificationEnum,
	normalizeTemplateMarkup,
} from "@repo/contracts"
import type { CtcLetterParty, CtcLetterSnapshot, CtcReleaseNoticeSnapshot } from "@repo/db/schema"

import { createBrandedLetter } from "./ctc-letterhead"

/**
 * RON-125 — the official Certified True Copy letters.
 *
 * Each letter is built once, at decision time, into a snapshot (`ctc_letter`) that is never
 * rewritten. The PDF and the email are both rendered from the same document model, so what the
 * principal downloads is what they were emailed. Section wording is the official template text.
 */

export const CTC_FACILITY_WEBSITE = "www.quanbylegal.com"

export const CTC_APPROVAL_TITLE =
	"NOTICE OF APPROVAL AND CONFIRMATION OF CERTIFIED TRUE COPY OF THE ELECTRONIC NOTARIZED DOCUMENT"

/** Official denial sheet, retitled for CTC (ticket: Recommended (resolved)). */
export const CTC_DENIAL_TITLE = "NOTICE OF DECLINED REQUEST FOR CERTIFIED TRUE COPY"

export const CTC_RELEASE_NOTICE_TITLE = "RELEASE NOTICE — CERTIFIED TRUE COPY"

export const CTC_DEFAULT_MODE_OF_RELEASE = "Electronic – download via Quanby Legal"

export const CTC_APPROVAL_RELEASE_CHANNEL_TEXT =
	"Copies of the approved records are attached to this letter or will be provided through the authorized release channel."

export const CTC_APPROVAL_AFTER_PAYMENT_TEXT =
	"The records listed above will be released after payment of the certification fee is confirmed and the copy is certified. The Mode of Release and Date of Release will appear on a separate release notice."

export const CTC_APPROVAL_SCOPE_PARAGRAPHS = [
	"This confirmation is based on the electronic notarial records reviewed by Quanby Legal – Quanby Solutions, Inc., in its capacity as an Electronic Notarization Facility.",
	"This letter confirms only the specific records and information identified in the verification results above. It shall not be construed as a judicial determination of the validity, enforceability, or legal sufficiency of the underlying document, nor as an official certification issued by the Supreme Court.",
	"Any official confirmation of an Electronic Notary Public's commission or certification by the Office of the Electronic Notary Administrator remains subject to the authority and procedures of the Supreme Court.",
	"All reproduced records and information are provided subject to applicable confidentiality, authorization, and data privacy requirements under Republic Act No. 10173 and other relevant laws and regulations.",
	"Thank you for allowing Quanby Legal to assist you with your verification and records request.",
] as const

export const CTC_DENIAL_REQUIREMENTS_INTRO =
	"Where applicable, the request may be reconsidered or resubmitted upon compliance with the following requirements:"

export const CTC_DENIAL_PROPER_OFFICE_TEXT =
	"If the requested verification or certification falls within the exclusive authority of the Supreme Court or the Office of the Electronic Notary Administrator, the requesting party may be directed to submit the appropriate request to the proper office."

export const CTC_DENIAL_RESUBMIT_PARAGRAPHS = [
	"The declining of this request does not necessarily constitute a finding that the electronic notarization or the Electronic Notary Public's commission is invalid.",
	"You may submit a new request or provide the additional documentation identified above for further evaluation, subject to applicable rules and procedures. Subsequent platform and processing fee will apply during this process.",
] as const

// ---------------------------------------------------------------------------------------------
// Document model
// ---------------------------------------------------------------------------------------------

export type LetterBlock =
	| { type: "title"; text: string }
	| { type: "rows"; rows: Array<{ label: string; value: string }> }
	| { type: "heading"; text: string }
	| { type: "subheading"; text: string }
	| { type: "para"; text: string; bold?: boolean }
	| { type: "check"; checked: boolean; text: string }
	| { type: "numbered"; items: string[] }
	| { type: "lines"; lines: string[] }
	/** RON-148: centered line under the title (Inspection / Reproduction notices). */
	| { type: "subtitle"; text: string }
	/** RON-148: signature line; the e-signature image (if any) is drawn above it. */
	| { type: "signature"; name: string; lines: string[] }

export type LetterDocument = { title: string; subject: string; blocks: LetterBlock[] }

const blank = (value: string | null | undefined) => (value?.trim() ? value.trim() : "—")

function detailRows(details: CtcLetterSnapshot["details"]) {
	return [
		{ label: "Electronic Notary Public (ENP)", value: blank(details.enpName) },
		{ label: "Electronic Notarial Commission No.", value: blank(details.commissionNo) },
		{ label: "Date of Notarization", value: blank(details.dateOfNotarization) },
		{ label: "Document Type", value: blank(details.documentType) },
		{ label: "Principal/s", value: blank(details.principals) },
		{ label: "Electronic Notarization Facility (ENF)", value: blank(details.enf) },
		{ label: "ENB Doc Entry No.", value: blank(details.enbEntryNo) },
	]
}

function partyLines(party: CtcLetterParty): string[] {
	return [party.name, party.address, party.email].map(line => line.trim()).filter(Boolean)
}

function checks<K extends string>(
	options: readonly K[],
	labels: Record<K, string>,
	chosen: readonly string[]
): LetterBlock[] {
	return options.map(key => ({ type: "check", checked: chosen.includes(key), text: labels[key] }))
}

export function approvalLetterDocument(letter: CtcLetterSnapshot): LetterDocument {
	const approval = letter.approval
	if (letter.kind !== "approval" || !approval) throw new Error("Not an approval letter")
	const recordsApproved = CtcRecordForReleaseEnum.options.map(
		(key): LetterBlock => ({
			type: "check",
			checked: approval.recordsApproved.includes(key),
			text:
				key === "other"
					? `Other: ${approval.recordsApproved.includes("other") ? blank(approval.recordsApprovedOther) : "____"}`
					: CTC_RECORD_FOR_RELEASE_LABELS[key],
		})
	)
	return {
		title: CTC_APPROVAL_TITLE,
		subject: `Notice of Approval — Certified True Copy request ${letter.referenceNo}`,
		blocks: [
			{ type: "title", text: CTC_APPROVAL_TITLE },
			{
				type: "rows",
				rows: [
					{ label: "Date of Approval", value: letter.dateLabel },
					{ label: "Request Reference No.", value: letter.referenceNo },
				],
			},
			{ type: "lines", lines: ["TO:", ...partyLines(letter.to)] },
			{ type: "rows", rows: [{ label: "Date of Request", value: blank(letter.dateOfRequest) }] },
			{
				type: "para",
				text: `This refers to your request for verification and a Certified True Copy of the electronic notarization described below, made pursuant to A.M. No. 24-10-14-SC, or the Rules on Electronic Notarization. After review of your request, its supporting documents and the Electronic Notarial Book (ENB), your request is APPROVED as follows.`,
			},
			{ type: "heading", text: "I. Details of the Electronic Notarization" },
			{ type: "rows", rows: detailRows(letter.details) },
			{ type: "heading", text: "II. Verification Results" },
			{ type: "subheading", text: "1. Electronic Notarial Commission Verification" },
			...checks(
				CtcCommissionVerificationEnum.options,
				CTC_COMMISSION_VERIFICATION_LABELS,
				approval.commissionVerification
			),
			{
				type: "para",
				text: `Commission Validity Period (if verified): From ${approval.commissionValidFrom ?? "____"} To ${approval.commissionValidTo ?? "____"}`,
			},
			{ type: "subheading", text: "2. Electronic Notarial Record Verification" },
			...checks(
				CtcRecordVerificationEnum.options,
				CTC_RECORD_VERIFICATION_LABELS,
				approval.recordVerification
			),
			{ type: "heading", text: "III. Records approved for release" },
			...recordsApproved,
			{ type: "para", text: CTC_APPROVAL_RELEASE_CHANNEL_TEXT },
			{ type: "para", text: CTC_APPROVAL_AFTER_PAYMENT_TEXT },
			{ type: "heading", text: "IV. Scope and Limitations of Confirmation" },
			...CTC_APPROVAL_SCOPE_PARAGRAPHS.map((text): LetterBlock => ({ type: "para", text })),
			{ type: "lines", lines: ["Very truly yours,", "", ...partyLines(letter.signatory)] },
			{
				type: "lines",
				lines: [
					"Attachments:",
					...(approval.attachments.length ? approval.attachments.map(a => `- ${a}`) : ["- None"]),
				],
			},
		],
	}
}

export function denialLetterDocument(letter: CtcLetterSnapshot): LetterDocument {
	const denial = letter.denial
	if (letter.kind !== "denial" || !denial) throw new Error("Not a denial letter")
	const reasons = CtcDenialReasonEnum.options.map(
		(key): LetterBlock => ({
			type: "check",
			checked: denial.reasons.includes(key),
			text:
				key === "other"
					? `Other: ${denial.reasons.includes("other") ? blank(denial.otherReason) : "____"}`
					: `${CTC_DENIAL_REASON_LABELS[key]} – ${CTC_DENIAL_REASON_DESCRIPTIONS[key]}`,
		})
	)
	return {
		title: CTC_DENIAL_TITLE,
		subject: `Notice of Declined Request — Certified True Copy ${letter.referenceNo}`,
		blocks: [
			{ type: "title", text: CTC_DENIAL_TITLE },
			{
				type: "rows",
				rows: [
					{ label: "Date of Denial", value: letter.dateLabel },
					{ label: "Denial Reference No.", value: letter.referenceNo },
				],
			},
			{ type: "lines", lines: ["TO:", ...partyLines(letter.to)] },
			{ type: "rows", rows: [{ label: "Date of Request", value: blank(letter.dateOfRequest) }] },
			{
				type: "para",
				text: "This refers to your request for a Certified True Copy of the electronic notarization described below, made pursuant to A.M. No. 24-10-14-SC, or the Rules on Electronic Notarization. After review, we regret to inform you that your request has been DECLINED for the reasons stated below.",
			},
			{ type: "heading", text: "I. Details of the Request" },
			{ type: "rows", rows: detailRows(letter.details) },
			{ type: "heading", text: "II. Reasons for Declining the Request" },
			...reasons,
			{ type: "heading", text: "III. Explanation and Additional Requirements" },
			{ type: "para", text: denial.explanation },
			...(denial.requirements.length
				? ([
						{ type: "para", text: CTC_DENIAL_REQUIREMENTS_INTRO },
						{ type: "numbered", items: denial.requirements },
					] satisfies LetterBlock[])
				: []),
			{ type: "para", text: CTC_DENIAL_PROPER_OFFICE_TEXT },
			{ type: "heading", text: "IV. Right to Resubmit or Seek Further Clarification" },
			...CTC_DENIAL_RESUBMIT_PARAGRAPHS.map((text): LetterBlock => ({ type: "para", text })),
			{
				type: "lines",
				lines: [
					"Very truly yours,",
					"",
					...partyLines(letter.signatory),
					"",
					CTC_ENF_NAME,
					CTC_FACILITY_WEBSITE,
				],
			},
		],
	}
}

export function ctcLetterDocument(letter: CtcLetterSnapshot): LetterDocument {
	return letter.kind === "approval" ? approvalLetterDocument(letter) : denialLetterDocument(letter)
}

export function releaseNoticeDocument(notice: CtcReleaseNoticeSnapshot): LetterDocument {
	return {
		title: CTC_RELEASE_NOTICE_TITLE,
		subject: `Your Certified True Copy is ready — ${notice.referenceNo}`,
		blocks: [
			{ type: "title", text: CTC_RELEASE_NOTICE_TITLE },
			{
				type: "rows",
				rows: [
					{ label: "Request Reference No.", value: notice.referenceNo },
					{ label: "Document", value: blank(notice.documentTitle) },
					{ label: "Mode of Release", value: notice.modeOfRelease },
					{ label: "Date of Release", value: notice.dateOfRelease },
				],
			},
			{ type: "lines", lines: ["TO:", ...partyLines(notice.to)] },
			{
				type: "para",
				text: "Payment has been confirmed and the Certified True Copy of your electronically notarized document has been certified. It is now released and available to download from your account.",
			},
			{ type: "para", text: `Download: ${notice.downloadUrl}` },
			{ type: "lines", lines: ["Very truly yours,", "", ...partyLines(notice.signatory)] },
		],
	}
}

// ---------------------------------------------------------------------------------------------
// Snapshot builders (pure)
// ---------------------------------------------------------------------------------------------

const LETTER_DATE = new Intl.DateTimeFormat("en-US", {
	timeZone: "Asia/Manila",
	month: "long",
	day: "numeric",
	year: "numeric",
})

export function ctcLetterDateLabel(date: Date): string {
	return LETTER_DATE.format(date)
}

type LetterContext = {
	issuedAt: Date
	referenceNo: string
	to: CtcLetterParty
	dateOfRequest: string
	details: CtcLetterSnapshot["details"]
	signatory: CtcLetterParty
}

export function buildCtcApprovalLetter(
	ctx: LetterContext & {
		approval: Omit<NonNullable<CtcLetterSnapshot["approval"]>, "attachments"> & {
			additionalAttachments: string[]
		}
		requestAttachments: string[]
	}
): CtcLetterSnapshot {
	const { additionalAttachments, ...approval } = ctx.approval
	return {
		kind: "approval",
		issuedAt: ctx.issuedAt.toISOString(),
		dateLabel: ctcLetterDateLabel(ctx.issuedAt),
		referenceNo: ctx.referenceNo,
		to: ctx.to,
		dateOfRequest: ctx.dateOfRequest,
		details: ctx.details,
		approval: {
			...approval,
			attachments: [...ctx.requestAttachments, ...additionalAttachments],
		},
		signatory: ctx.signatory,
	}
}

export function buildCtcDenialLetter(
	ctx: LetterContext & { denial: NonNullable<CtcLetterSnapshot["denial"]> }
): CtcLetterSnapshot {
	return {
		kind: "denial",
		issuedAt: ctx.issuedAt.toISOString(),
		dateLabel: ctcLetterDateLabel(ctx.issuedAt),
		referenceNo: ctx.referenceNo,
		to: ctx.to,
		dateOfRequest: ctx.dateOfRequest,
		details: ctx.details,
		denial: ctx.denial,
		signatory: ctx.signatory,
	}
}

export function buildCtcReleaseNotice(args: {
	releasedAt: Date
	referenceNo: string
	to: CtcLetterParty
	documentTitle: string
	downloadUrl: string
	signatory: CtcLetterParty
	modeOfRelease?: string
}): CtcReleaseNoticeSnapshot {
	return {
		issuedAt: args.releasedAt.toISOString(),
		referenceNo: args.referenceNo,
		to: args.to,
		documentTitle: args.documentTitle,
		modeOfRelease: args.modeOfRelease ?? CTC_DEFAULT_MODE_OF_RELEASE,
		dateOfRelease: ctcLetterDateLabel(args.releasedAt),
		downloadUrl: args.downloadUrl,
		signatory: args.signatory,
	}
}

// ---------------------------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------------------------

/**
 * RON-140: every CTC letter PDF (in-app view, download and the email attachment) is drawn on the
 * shared branded letterhead with real checkboxes and a footer.
 */
export async function renderLetterPdf(
	doc: LetterDocument,
	opts: { signatureImageDataUrl?: string | null } = {}
): Promise<Buffer> {
	const letter = await createBrandedLetter(doc.title)
	const write = letter.write

	// RON-148: template markup (`<text weight="semibold">`) is drawn as bold, never literally.
	for (const block of normalizeTemplateMarkup(doc.blocks) as LetterBlock[]) {
		switch (block.type) {
			case "title":
				write(block.text, { size: 12.5, bold: true, gap: 10, align: "center" })
				break
			case "subtitle":
				write(block.text, { size: 10.5, bold: true, gap: 10, align: "center" })
				break
			case "signature": {
				letter.moveDown(4)
				const match = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(opts.signatureImageDataUrl ?? "")
				if (match) {
					// A fresh Uint8Array: Buffer.from(base64) shares a pool, and pdf-lib reads JPEGs through `.buffer`.
					const bytes = Uint8Array.from(Buffer.from(match[2]!, "base64"))
					const image =
						match[1]!.toLowerCase() === "png"
							? await letter.pdf.embedPng(bytes)
							: await letter.pdf.embedJpg(bytes)
					letter.drawImage(image, 200, 60)
				} else {
					letter.moveDown(24)
				}
				letter.rule()
				write(block.name, { bold: true, gap: 0 })
				for (const line of block.lines) write(line, { gap: 0 })
				letter.moveDown(8)
				break
			}
			case "heading":
				letter.moveDown(4)
				write(block.text, { size: 11, bold: true })
				break
			case "subheading":
				write(block.text, { bold: true })
				break
			case "rows":
				for (const row of block.rows) write(`${row.label}: ${row.value}`, { gap: 1 })
				letter.moveDown(4)
				break
			case "para":
				write(block.text, { gap: 6, bold: block.bold === true })
				break
			case "check":
				letter.checkbox(block.checked, block.text)
				break
			case "numbered":
				block.items.forEach((item, i) => write(`${i + 1}. ${item}`, { indent: 10, gap: 2 }))
				letter.moveDown(4)
				break
			case "lines":
				for (const line of block.lines) write(line || " ", { gap: 0 })
				letter.moveDown(8)
				break
		}
	}
	return letter.finish()
}

function escapeHtml(input: string): string {
	return input
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;")
}

/** Plain text and simple HTML bodies of a letter, for the email that carries its PDF. */
export function renderLetterEmailBody(doc: LetterDocument): { text: string; html: string } {
	const text: string[] = []
	const html: string[] = []
	for (const block of normalizeTemplateMarkup(doc.blocks) as LetterBlock[]) {
		switch (block.type) {
			case "subtitle":
				text.push(block.text, "")
				html.push(
					`<p style="font-weight:600;text-align:center;margin:0 0 12px;">${escapeHtml(block.text)}</p>`
				)
				break
			case "signature":
				text.push("", "______________________", block.name, ...block.lines)
				html.push(
					`<p style="margin:16px 0 8px;"><strong>${escapeHtml(block.name)}</strong><br>${block.lines.map(line => escapeHtml(line)).join("<br>")}</p>`
				)
				break
			case "title":
				text.push(block.text, "")
				html.push(
					`<h1 style="font-size:18px;line-height:1.35;margin:0 0 14px;">${escapeHtml(block.text)}</h1>`
				)
				break
			case "heading":
				text.push("", block.text)
				html.push(`<h2 style="font-size:15px;margin:18px 0 6px;">${escapeHtml(block.text)}</h2>`)
				break
			case "subheading":
				text.push(block.text)
				html.push(`<p style="font-weight:600;margin:8px 0 4px;">${escapeHtml(block.text)}</p>`)
				break
			case "rows":
				for (const row of block.rows) text.push(`${row.label}: ${row.value}`)
				html.push(
					block.rows
						.map(
							row =>
								`<div><strong>${escapeHtml(row.label)}:</strong> ${escapeHtml(row.value)}</div>`
						)
						.join("")
				)
				break
			case "para":
				text.push(block.text)
				html.push(
					block.bold
						? `<p style="margin:8px 0;"><strong>${escapeHtml(block.text)}</strong></p>`
						: `<p style="margin:8px 0;">${escapeHtml(block.text)}</p>`
				)
				break
			case "check":
				text.push(`${block.checked ? "[X]" : "[ ]"} ${block.text}`)
				html.push(
					`<div style="margin:2px 0 2px 12px;">${block.checked ? "☑" : "☐"} ${escapeHtml(block.text)}</div>`
				)
				break
			case "numbered":
				block.items.forEach((item, i) => text.push(`${i + 1}. ${item}`))
				html.push(`<ol>${block.items.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ol>`)
				break
			case "lines":
				text.push("", ...block.lines)
				html.push(
					`<p style="margin:12px 0;">${block.lines.map(line => escapeHtml(line)).join("<br>")}</p>`
				)
				break
		}
	}
	return { text: text.join("\n"), html: html.join("\n") }
}
