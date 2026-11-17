/**
 * The two notices a signer email correction sends (QUA-715).
 *
 * Deliberately not built on `buildQuicksignSessionInviteEmail`: that template
 * still carries "Quanby Legal" strings (BUG-013 / QUA-683), and copying them
 * into new copy would spread the defect. Everything here says
 * "Notario.PH by Qlegal" with no suffix.
 *
 * The withdrawal notice never names the address the session moved to (PRD D33).
 * The person at the mistyped address is often an uninvolved third party, and
 * telling them who the document really belongs to would leak the intended
 * recipient to someone who was never meant to see the ceremony at all.
 */

const PRODUCT = "Notario.PH by Qlegal"
const COMPANY = "Quanby Solutions, Inc."

export type SignerEmailCorrectionEmail = { subject: string; html: string; text: string }

function escapeHtml(input: string): string {
	return input
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;")
}

function shell(heading: string, body: string): string {
	return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#05060f;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#05060f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0f1117;border-radius:12px;padding:32px;color:#f1f5f9;">
          <tr><td style="text-align:center;padding-bottom:20px;">
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">${escapeHtml(heading)}</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">${PRODUCT}</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
${body}
          </td></tr>
          <tr><td style="padding-top:20px;text-align:center;color:#64748b;font-size:12px;">
            ${COMPANY}
          </td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/**
 * To the corrected address: the signer has a working link again.
 *
 * The URL carries the slot's fresh invite secret, so this message is the only
 * place it travels. It is never logged.
 */
export function buildCorrectedSignerInviteEmail(args: {
	recipientName: string
	enpName: string
	documentTitle: string
	signDocumentUrl: string
}): SignerEmailCorrectionEmail {
	const subject = `${args.enpName} sent you a corrected signing link — ${args.documentTitle}`
	const text = [
		`Hello ${args.recipientName},`,
		"",
		`${args.enpName} corrected the email address on "${args.documentTitle}", and this signing request is now assigned to you.`,
		"",
		"Any earlier link for this document no longer works. Use this one:",
		args.signDocumentUrl,
		"",
		`${PRODUCT}`,
		COMPANY,
	].join("\n")

	const html = shell(
		"Your corrected signing link",
		`            <p style="margin:0 0 12px;">Hello <strong>${escapeHtml(args.recipientName)}</strong>,</p>
            <p style="margin:0 0 16px;color:#8892a4;">
              <strong style="color:#f1f5f9;">${escapeHtml(args.enpName)}</strong> corrected the email address on
              <strong style="color:#f1f5f9;">${escapeHtml(args.documentTitle)}</strong>, and this signing request is now assigned to you.
            </p>
            <p style="margin:0 0 16px;color:#8892a4;">Any earlier link for this document no longer works.</p>
            <p style="margin:0;text-align:center;">
              <a href="${escapeHtml(args.signDocumentUrl)}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;">
                Open signing link
              </a>
            </p>`
	)
	return { subject, html, text }
}

/**
 * To the mistyped address: this session is no longer yours.
 *
 * No link, and no mention of where the request went. `recipientName` is the
 * name the ENP typed onto the slot, which that mailbox already received in the
 * original invite, so repeating it leaks nothing new.
 */
export function buildWithdrawnSignerNoticeEmail(args: {
	recipientName: string
	enpName: string
	documentTitle: string
}): SignerEmailCorrectionEmail {
	const subject = `Signing request withdrawn — ${args.documentTitle}`
	const text = [
		`Hello ${args.recipientName},`,
		"",
		`${args.enpName} has withdrawn the signing request for "${args.documentTitle}" from this email address. It was reassigned to the correct signer.`,
		"",
		"Your access to that signing session has ended and any link you received no longer works. No action is needed from you, and nothing you may have done in the session was recorded as your signature.",
		"",
		"If you think this was a mistake, reply to the notary public who contacted you.",
		"",
		`${PRODUCT}`,
		COMPANY,
	].join("\n")

	const html = shell(
		"Signing request withdrawn",
		`            <p style="margin:0 0 12px;">Hello <strong>${escapeHtml(args.recipientName)}</strong>,</p>
            <p style="margin:0 0 16px;color:#8892a4;">
              <strong style="color:#f1f5f9;">${escapeHtml(args.enpName)}</strong> has withdrawn the signing request for
              <strong style="color:#f1f5f9;">${escapeHtml(args.documentTitle)}</strong> from this email address. It was reassigned to the correct signer.
            </p>
            <p style="margin:0 0 16px;color:#8892a4;">
              Your access to that signing session has ended and any link you received no longer works. No action is
              needed from you, and nothing you may have done in the session was recorded as your signature.
            </p>
            <p style="margin:0;color:#8892a4;">
              If you think this was a mistake, reply to the notary public who contacted you.
            </p>`
	)
	return { subject, html, text }
}
