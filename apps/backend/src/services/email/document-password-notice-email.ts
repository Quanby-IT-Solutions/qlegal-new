export function buildDocumentPasswordNoticeEmail(args: {
	documentTitle: string
	enpName: string
	documentPassword: string
	/**
	 * qsign-sealed documents: the password opens this verification page, not the PDF
	 * (the sealed PDF is never encrypted). Unset keeps the DocOnChain wording.
	 */
	verifyUrl?: string
}): { subject: string; html: string; text: string } {
	const title = args.documentTitle.trim() || "Notarized document"
	const password = args.documentPassword.trim()
	const verifyUrl = args.verifyUrl?.trim()
	const subject = `Document password — ${title}`
	const usage = verifyUrl
		? `Use this password to open the document's verification record at ${verifyUrl}. The PDF file itself has no password.`
		: "Use this password when opening the sealed PDF attachment (or any downloaded copy from Quanby Legal)."
	// qsign: the password gates the verification record; the PDF file opens without one.
	const protectedWhat = verifyUrl
		? "has a password-protected verification record"
		: "is password-protected"

	const text = [
		"Hello,",
		"",
		`The notarized document "${title}" from ${args.enpName} ${protectedWhat}.`,
		"",
		`Document password: ${password}`,
		"",
		usage,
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
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">Document password</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">Quanby Legal — Electronic Notarization</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
            <p style="margin:0 0 12px;">Hello,</p>
            <p style="margin:0 0 16px;color:#8892a4;">
              <strong style="color:#f1f5f9;">${escapeHtml(title)}</strong> notarized by
              <strong style="color:#f1f5f9;">${escapeHtml(args.enpName)}</strong> ${protectedWhat}.
            </p>
            <p style="margin:0;padding:12px;background:rgba(167,139,250,0.12);border:1px solid rgba(167,139,250,0.35);border-radius:8px;color:#e9d5ff;font-size:14px;line-height:1.5;">
              <strong style="color:#f1f5f9;">Document password:</strong>
              <span style="font-family:monospace;letter-spacing:0.04em;">${escapeHtml(password)}</span>
            </p>${
							verifyUrl
								? `
            <p style="margin:12px 0 0;color:#8892a4;font-size:13px;">
              Use it to open the document's verification record:
              <a href="${escapeHtml(verifyUrl)}" style="color:#c4b5fd;">${escapeHtml(verifyUrl)}</a>.
              The PDF file itself has no password.
            </p>`
								: ""
						}
          </td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

	return { subject, html, text }
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
}
