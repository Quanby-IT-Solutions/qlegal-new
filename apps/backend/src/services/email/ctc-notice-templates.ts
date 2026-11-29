import type { CtcLetterSnapshot, CtcReleaseNoticeSnapshot } from "@repo/db/schema"

import { emailPalette } from "@/common/brand/brand"
import { currentBrand } from "@/common/brand/brand-context"
import {
	ctcLetterDocument,
	releaseNoticeDocument,
	renderLetterEmailBody,
	type LetterDocument,
} from "@/modules/v1/document-review-requests/lib/ctc-letters"
import {
	ctcStepEmailDocument,
	type CtcStepEmailTemplate,
} from "@/modules/v1/document-review-requests/lib/ctc-step-emails"

import type { RenderedEmail } from "./transactional-templates"

/**
 * RON-125 — Certified True Copy emails.
 *
 * `ctc_request_approved` / `ctc_request_denied` carry the official Approval or Denial letter
 * (`vars.letter`, the stored snapshot as JSON); the PDF of the same letter is attached by the
 * sender. `ctc_release_notice` is the short release notice (`vars.notice`). Every letter is
 * signed by the originating ENP.
 */

type Vars = Record<string, string>

export type CtcNoticeTemplate = "ctc_request_approved" | "ctc_request_denied" | "ctc_release_notice"

function escapeHtml(input: string): string {
	return input
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;")
}

function parse<T>(raw: string | undefined, what: string): T {
	if (!raw?.trim()) throw new Error(`${what} is required to render this email`)
	return JSON.parse(raw) as T
}

/** RON-148: the branded letter email shell, shared with the Inspection / Reproduction emails. */
export function renderLetterEmailShell(
	doc: LetterDocument,
	vars: Vars,
	intro: string
): RenderedEmail {
	const brand = currentBrand()
	const palette = emailPalette(brand)
	const body = renderLetterEmailBody(doc)
	const reviewUrl = vars.reviewUrl?.trim()
	const year = new Date().getFullYear()
	const text = [
		intro,
		"",
		body.text,
		...(reviewUrl ? ["", `View your request on ${brand.shortName}: ${reviewUrl}`] : []),
		"",
		`© ${year} ${brand.operator}. All rights reserved.`,
	].join("\n")
	const html = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(doc.subject)}</title></head>
  <body style="margin:0;padding:0;background:${palette.bg};font-family:ui-sans-serif,system-ui,sans-serif;color:${palette.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${palette.bg};padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="background:${palette.card};border:1px solid ${palette.border};border-radius:16px;overflow:hidden;">
          <tr><td style="height:5px;background:${palette.primary};">&nbsp;</td></tr>
          <tr><td style="padding:24px 32px 0;font-size:14px;line-height:1.7;color:${palette.muted};">${escapeHtml(intro)}</td></tr>
          <tr><td style="padding:16px 32px 0;font-size:14px;line-height:1.7;color:${palette.text};">${body.html}</td></tr>
          ${
						reviewUrl
							? `<tr><td style="padding:16px 32px 0;"><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:${palette.primary};color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:10px;">View your request on ${escapeHtml(brand.shortName)}</a></td></tr>`
							: ""
					}
          <tr><td style="padding:24px 32px;font-size:12px;color:${palette.muted};">© ${year} ${escapeHtml(brand.operator)}. All rights reserved.</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
	return { subject: doc.subject, text, html }
}

export function renderCtcLetterEmail(vars: Vars): RenderedEmail {
	const letter = parse<CtcLetterSnapshot>(vars.letter, "The CTC letter")
	const intro =
		letter.kind === "approval"
			? "Your Certified True Copy request has been approved. The official letter is below and attached as a PDF. Your notary will send the fee quote next."
			: "Your Certified True Copy request has been declined. The official letter is below and attached as a PDF. No fee is due."
	return renderLetterEmailShell(ctcLetterDocument(letter), vars, intro)
}

/** RON-153: the CTC step emails (new request, received, fee quote, paid / ready). */
export function renderCtcStepEmail(template: CtcStepEmailTemplate, vars: Vars): RenderedEmail {
	const { doc, intro } = ctcStepEmailDocument(template, vars)
	return renderLetterEmailShell(doc, vars, intro)
}

export function renderCtcReleaseNoticeEmail(vars: Vars): RenderedEmail {
	const notice = parse<CtcReleaseNoticeSnapshot>(vars.notice, "The CTC release notice")
	return renderLetterEmailShell(
		releaseNoticeDocument(notice),
		vars,
		"Your Certified True Copy has been released and is ready to download."
	)
}
