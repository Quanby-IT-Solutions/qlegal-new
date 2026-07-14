export function buildEnbSigningInviteEmail(args: {
	recipientName: string
	enpName: string
	documentTitle: string
	/** Additional pending ENB entries beyond the first (0 = single entry). */
	extraEntryCount?: number
	notarizationTypeLabel: string
	signEnbUrl: string
	requiresIenAcknowledgment?: boolean
	/** IEN live: principal confirms acknowledgment; DocOnChain document signature is recorded. */
	usesDoconchainPrincipalSignature?: boolean
}): { subject: string; html: string; text: string } {
	const ien = args.requiresIenAcknowledgment === true
	const doconchainPrincipal = args.usesDoconchainPrincipalSignature === true
	const extra = args.extraEntryCount ?? 0
	const entrySummary =
		extra > 0
			? `"${args.documentTitle}" and ${extra} other notarial book ${extra === 1 ? "entry" : "entries"}`
			: `"${args.documentTitle}"`

	const subject = doconchainPrincipal
		? `${args.enpName} — confirm your notarial book entry`
		: ien
			? `${args.enpName} — sign the electronic notarial book`
			: `${args.enpName} — sign your notarial book entry`

	const ienNoticeText = doconchainPrincipal
		? [
				"Open the link below, read the notarial acknowledgment, check the confirmation box, then confirm. We will record the signature you already used on the document in the electronic notarial book (ENB).",
				"",
			]
		: ien
			? [
					"You will be asked to read the notarial acknowledgment statement, check a box confirming you have read it, then sign your entry in the electronic notarial book (ENB).",
					"",
				]
			: [
					"Open the link below to review and sign your entry in the electronic notarial book (ENB).",
					"",
				]

	const ienNoticeHtml = doconchainPrincipal
		? `<p style="margin:16px 0 0;padding:12px;background:rgba(124,58,237,0.12);border:1px solid rgba(124,58,237,0.35);border-radius:8px;color:#c4b5fd;font-size:13px;line-height:1.5;">
            <strong style="color:#e9d5ff;">Confirm acknowledgment:</strong> Read the statement, check the box, then confirm. Your DocOnChain document signature is saved on the ENB entry — you do not draw a new signature.
          </p>`
		: ien
			? `<p style="margin:16px 0 0;padding:12px;background:rgba(124,58,237,0.12);border:1px solid rgba(124,58,237,0.35);border-radius:8px;color:#c4b5fd;font-size:13px;line-height:1.5;">
            <strong style="color:#e9d5ff;">Before signing:</strong> Read the notarial acknowledgment statement, check the confirmation box, then sign your ENB entry. Your acknowledgment is recorded in the notarial registry.
          </p>`
			: ""

	const ctaLabel = doconchainPrincipal ? "Confirm notarial book" : "Sign notarial book"

	const text = [
		`Hello ${args.recipientName},`,
		"",
		`${args.enpName} has completed notarization of ${entrySummary} (${args.notarizationTypeLabel}).`,
		"",
		doconchainPrincipal
			? "One final step remains: confirm the electronic notarial book entry for this act."
			: "One final step remains: sign the electronic notarial book entry for this act.",
		"",
		...ienNoticeText,
		`${ctaLabel}:`,
		args.signEnbUrl,
		"",
		"If prompted to sign in, use the same QLegal account you used for document signing.",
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
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">${doconchainPrincipal ? "Confirm the notarial book" : "Sign the notarial book"}</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">Quanby Legal — Electronic Notarization</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
            <p style="margin:0 0 12px;">Hello <strong>${escapeHtml(args.recipientName)}</strong>,</p>
            <p style="margin:0 0 16px;color:#8892a4;">
              <strong style="color:#f1f5f9;">${escapeHtml(args.enpName)}</strong> has completed notarization. One final step remains: ${doconchainPrincipal ? "confirm your entry" : "sign your entry"} in the electronic notarial book.
            </p>
            <p style="margin:0 0 6px;"><span style="color:#8892a4;">Document:</span> ${escapeHtml(args.documentTitle)}${extra > 0 ? ` <span style="color:#8892a4;">(+${extra} more)</span>` : ""}</p>
            <p style="margin:0;"><span style="color:#8892a4;">Type:</span> ${escapeHtml(args.notarizationTypeLabel)}</p>
            ${ienNoticeHtml}
          </td></tr>
          <tr><td style="padding:24px 0 20px;text-align:center;">
            <a href="${args.signEnbUrl}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;">
              ${ctaLabel}
            </a>
          </td></tr>
          <tr><td style="color:#8892a4;font-size:12px;line-height:1.5;text-align:center;">
            If prompted to sign in, use the same QLegal account you used for document signing. You do not need to browse the app — this link opens the ${doconchainPrincipal ? "confirmation" : "signing"} screen directly.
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
