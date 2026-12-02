/**
 * T-015: "A corrected copy of your notarized document was issued." Sent to the ENP, the
 * principals (with the verify-page password reminder) and witnesses (without it), with the
 * corrected PDF attached. The issuer is never named; the reason is shown (Q5). T-015b (D5): a
 * certificate correction adds one line of changed field names, never values.
 */
export function buildNotarizedRevisionNoticeEmail(args: {
	documentTitle: string
	reason: string
	newCode: string
	verifyUrl: string
	previousCode: string
	/** ENP and principals: remind them the verification-page password is unchanged. */
	includePasswordNote: boolean
	/** No stored password could be reused, so the new version has its own. */
	passwordRotated?: boolean
	/** The ENP is the notary: never tell them to "ask your notary" for a rotated password. */
	recipientIsEnp?: boolean
	/** T-015b: "Certificate details corrected: Act type, ENP name." (names only). */
	certificateLine?: string | null
}): { subject: string; html: string; text: string; filename: string } {
	const title = args.documentTitle.trim() || "Notarized document"
	const safeTitle = title.replace(/[^\w\s.-]+/g, "").trim() || "notarized-document"
	const filename = `${safeTitle.replace(/\s+/g, "-")}-corrected-${args.newCode}.pdf`
	const subject = `Corrected copy issued — ${title}`
	const passwordLine = args.includePasswordNote
		? args.passwordRotated
			? args.recipientIsEnp
				? "This corrected copy has a new verification-page password; the previous one no longer opens it."
				: "This corrected copy has a new verification-page password. Ask your notary for it."
			: "Use the same document password to open the verification record."
		: null

	const text = [
		"Hello,",
		"",
		`A corrected copy of your notarized document "${title}" was issued.`,
		"",
		...(args.certificateLine ? [args.certificateLine] : []),
		`Reason: ${args.reason}`,
		`New verification code: ${args.newCode}`,
		`Verify: ${args.verifyUrl}`,
		"",
		`The previous copy ${args.previousCode} remains on record and now shows as superseded.`,
		...(passwordLine ? [passwordLine] : []),
		"The corrected PDF is attached to this email.",
		"",
		"Quanby Legal — Electronic Notarization",
	].join("\n")

	const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#05060f;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#05060f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0f1117;border-radius:12px;padding:32px;color:#f1f5f9;">
          <tr><td style="text-align:center;padding-bottom:20px;">
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">Corrected copy issued</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">Quanby Legal — Electronic Notarization</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
            <p style="margin:0 0 12px;">Hello,</p>
            <p style="margin:0 0 12px;color:#8892a4;">A corrected copy of <strong style="color:#f1f5f9;">${escapeHtml(title)}</strong> was issued.</p>
            ${args.certificateLine ? `<p style="margin:0 0 12px;color:#8892a4;">${escapeHtml(args.certificateLine)}</p>` : ""}
            <p style="margin:0 0 12px;color:#8892a4;"><strong style="color:#f1f5f9;">Reason:</strong> ${escapeHtml(args.reason)}</p>
            <p style="margin:0 0 12px;color:#8892a4;"><strong style="color:#f1f5f9;">New verification code:</strong> <span style="font-family:monospace;">${escapeHtml(args.newCode)}</span><br/>
              <a href="${escapeHtml(args.verifyUrl)}" style="color:#c4b5fd;">${escapeHtml(args.verifyUrl)}</a></p>
            <p style="margin:0 0 12px;color:#8892a4;">The previous copy <span style="font-family:monospace;">${escapeHtml(args.previousCode)}</span> remains on record and now shows as superseded.</p>
            ${passwordLine ? `<p style="margin:0 0 12px;color:#c4b5fd;">${escapeHtml(passwordLine)}</p>` : ""}
            <p style="margin:0;color:#8892a4;">The corrected PDF is attached to this email.</p>
          </td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

	return { subject, html, text, filename }
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;")
}
