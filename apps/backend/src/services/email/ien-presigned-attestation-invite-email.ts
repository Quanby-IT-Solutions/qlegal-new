export function buildIenPresignedAttestationInviteEmail(args: {
	recipientName: string
	enpName: string
	documentTitle: string
	notarizationTypeLabel: string
	role: "principal" | "witness"
	attestUrl: string
}): { subject: string; html: string; text: string } {
	const roleLabel = args.role === "witness" ? "Witness" : "Principal"
	const subject = `${args.enpName} — confirm your notarial attestation for ${args.documentTitle}`
	const cta = "Review and confirm attestation"

	const text = [
		`Hello ${args.recipientName},`,
		"",
		`${args.enpName} is notarizing "${args.documentTitle}" (${args.notarizationTypeLabel}) through in-person electronic notarization (IEN).`,
		"",
		`Your role: ${roleLabel}`,
		"",
		"Before the notary can sign, open the link below, read the notarial statement, check the box, and click Done. You do not need to sign the document again.",
		"",
		`${cta}:`,
		args.attestUrl,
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
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">${escapeHtml(cta)}</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">Quanby Legal — ${escapeHtml(roleLabel)}</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
            <p style="margin:0 0 12px;">Hello <strong>${escapeHtml(args.recipientName)}</strong>,</p>
            <p style="margin:0 0 16px;color:#8892a4;">
              <strong style="color:#f1f5f9;">${escapeHtml(args.enpName)}</strong> needs your notarial attestation before signing this document.
            </p>
            <p style="margin:0 0 6px;"><span style="color:#8892a4;">Document:</span> ${escapeHtml(args.documentTitle)}</p>
            <p style="margin:0;"><span style="color:#8892a4;">Type:</span> ${escapeHtml(args.notarizationTypeLabel)}</p>
            <p style="margin:16px 0 0;padding:12px;background:rgba(124,58,237,0.12);border:1px solid rgba(124,58,237,0.35);border-radius:8px;color:#c4b5fd;font-size:13px;line-height:1.5;">
              Read the notarial statement, check the box, and click <strong style="color:#e9d5ff;">Done</strong>. You do not need to sign the document again.
            </p>
          </td></tr>
          <tr><td style="padding:24px 0 20px;text-align:center;">
            <a href="${escapeHtml(args.attestUrl)}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;">
              ${escapeHtml(cta)}
            </a>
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
