/**
 * Tier 2 document verification mail (SC QR Verification V3): the verifier's one-time code
 * and the principal's "someone viewed your document" notice. Same look as the document
 * password notice.
 */
import { currentBrand } from "@/common/brand/brand-context"

/** The product name for this request, with nothing appended after it. */
function productName(): string {
	return currentBrand().name
}

const VERIFIER_TYPE_LABELS: Record<string, string> = {
	private_individual: "Private individual",
	company: "Private company / organization",
	government_agency: "Government agency",
}

export function verifierTypeLabel(type: string): string {
	return VERIFIER_TYPE_LABELS[type] ?? type
}

const PHT_DATE_TIME = new Intl.DateTimeFormat("en-US", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "short",
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
})

/** `Nov 15, 2026, 7:40 PM PHT`. */
export function formatPht(date: Date): string {
	return `${PHT_DATE_TIME.format(date)} PHT`
}

function layout(heading: string, inner: string): string {
	return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#05060f;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#05060f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0f1117;border-radius:12px;padding:32px;color:#f1f5f9;">
          <tr><td style="text-align:center;padding-bottom:20px;">
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">${escapeHtml(heading)}</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">${escapeHtml(productName())}</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
${inner}
          </td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/** The 6-digit code a verifier types on the verify page to open the full document. */
export function buildVerifierCodeEmail(args: {
	code: string
	verifierName: string
	documentTitle: string
	verificationCode: string
	verificationSessionId: string
	expiresAt: Date
	verifyUrl: string
}): { subject: string; html: string; text: string } {
	const title = args.documentTitle.trim() || "Notarized document"
	const subject = `${args.code} is your document verification code`
	const text = [
		`Hello ${args.verifierName},`,
		"",
		`Your one-time code to view "${title}" (${args.verificationCode}) is:`,
		"",
		args.code,
		"",
		`This code is valid for 5 minutes (until ${formatPht(args.expiresAt)}). Enter it on the verification page: ${args.verifyUrl}`,
		`Verification session: ${args.verificationSessionId}`,
		"",
		"The document's principal will be told that you viewed it. If you did not ask for this code, ignore this email.",
		"",
		productName(),
	].join("\n")

	const html = layout(
		"Document verification code",
		`            <p style="margin:0 0 12px;">Hello ${escapeHtml(args.verifierName)},</p>
            <p style="margin:0 0 16px;color:#8892a4;">
              Your one-time code to view <strong style="color:#f1f5f9;">${escapeHtml(title)}</strong>
              (<span style="font-family:monospace;">${escapeHtml(args.verificationCode)}</span>) is:
            </p>
            <p style="margin:0;padding:14px;text-align:center;background:rgba(167,139,250,0.12);border:1px solid rgba(167,139,250,0.35);border-radius:8px;color:#e9d5ff;font-size:28px;font-family:monospace;letter-spacing:0.3em;">
              ${escapeHtml(args.code)}
            </p>
            <p style="margin:12px 0 0;color:#8892a4;font-size:13px;">
              This code is valid for 5 minutes (until ${escapeHtml(formatPht(args.expiresAt))}). Enter it on the
              <a href="${escapeHtml(args.verifyUrl)}" style="color:#c4b5fd;">verification page</a>.
              Verification session: <span style="font-family:monospace;">${escapeHtml(args.verificationSessionId)}</span>
            </p>
            <p style="margin:12px 0 0;color:#8892a4;font-size:12px;">
              The document's principal will be told that you viewed it. If you did not ask for this code, ignore this email.
            </p>`
	)
	return { subject, html, text }
}

/** Tells a principal that a verifier opened the full document with an email code. */
export function buildDocumentViewedEmail(args: {
	documentTitle: string
	verificationCode: string
	verifierName: string
	verifierType: string
	verifierEmail: string
	/** Organization or agency named on the identity form (company / government only). */
	verifierOrganization?: string | null
	viewedAt: Date
	verificationSessionId: string
}): { subject: string; html: string; text: string } {
	const title = args.documentTitle.trim() || "Notarized document"
	const subject = `Your notarized document was viewed — ${title}`
	const rows: Array<[string, string]> = [
		["Viewed by", args.verifierName],
		["Verifier type", verifierTypeLabel(args.verifierType)],
		...(args.verifierOrganization?.trim()
			? [["Organization / agency", args.verifierOrganization.trim()] as [string, string]]
			: []),
		["Email", args.verifierEmail],
		["Time", formatPht(args.viewedAt)],
		["Verification session", args.verificationSessionId],
		["Document code", args.verificationCode],
	]
	const text = [
		"Hello,",
		"",
		`Someone verified their email and opened your notarized document "${title}".`,
		"",
		...rows.map(([label, value]) => `${label}: ${value}`),
		"",
		`You can change who can view the full document from your Notarized page in ${productName()}.`,
		"",
		productName(),
	].join("\n")

	const html = layout(
		"Your document was viewed",
		`            <p style="margin:0 0 12px;">Hello,</p>
            <p style="margin:0 0 16px;color:#8892a4;">
              Someone verified their email and opened your notarized document
              <strong style="color:#f1f5f9;">${escapeHtml(title)}</strong>.
            </p>
            <table cellpadding="0" cellspacing="0" style="width:100%;font-size:13px;">
${rows
	.map(
		([label, value]) =>
			`              <tr><td style="padding:4px 12px 4px 0;color:#8892a4;white-space:nowrap;">${escapeHtml(label)}</td><td style="padding:4px 0;color:#f1f5f9;">${escapeHtml(value)}</td></tr>`
	)
	.join("\n")}
            </table>
            <p style="margin:12px 0 0;color:#8892a4;font-size:12px;">
              You can change who can view the full document from your Notarized page in ${escapeHtml(productName())}.
            </p>`
	)
	return { subject, html, text }
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
}
