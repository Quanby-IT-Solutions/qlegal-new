export type IenSigningTurnRole = "principal" | "witness" | "enp"

export function buildIenSigningTurnInviteEmail(args: {
	recipientName: string
	enpName: string
	documentTitle: string
	notarizationTypeLabel: string
	role: IenSigningTurnRole
	/** @deprecated IEN has no LiveKit lobby; callers may still pass a lobby URL but it is unused. */
	joinSessionUrl: string
	signDocumentUrl: string
}): { subject: string; html: string; text: string } {
	const roleLabel =
		args.role === "witness" ? "Witness" : args.role === "enp" ? "Notary (ENP)" : "Principal"

	const subject =
		args.role === "principal"
			? `${args.enpName} invited you to sign — ${args.documentTitle}`
			: args.role === "witness"
				? `${args.enpName} — your witness signature is needed`
				: `${args.enpName} — your notary signature is needed`

	const turnNoticeText =
		args.role === "principal"
			? [
					"Your signing link is ready for this in-person electronic notarization (IEN). If a schedule was set for you, signing stays locked until that window opens.",
					"",
					"Before signing, you will confirm the notarial statement, then complete liveness and location verification on the same device.",
					"",
				]
			: args.role === "witness"
				? [
						"Your witness signing link is ready. Signing stays locked until your scheduled window opens (if set) and earlier signers have finished.",
						"",
						"Before you can sign, you will read the notarial statement and confirm your acknowledgment.",
						"",
					]
				: [
						"The principal and all witnesses have finished signing. It is now your turn to complete the notary signature.",
						"",
					]

	const signCta =
		args.role === "enp"
			? "Verify presence & sign as notary"
			: args.role === "principal"
				? "Verify presence & sign document"
				: "Review and sign document"

	const text = [
		`Hello ${args.recipientName},`,
		"",
		`${args.enpName} has prepared "${args.documentTitle}" for in-person electronic notarization (${args.notarizationTypeLabel}).`,
		"",
		`Your role: ${roleLabel}`,
		"",
		...turnNoticeText,
		`${signCta}:`,
		args.signDocumentUrl,
		"",
		// SE-6: the same link is delivered to the signer's QChat messages.
		"Your session link is also in QChat — open QChat on Quanby Legal to find it.",
		"",
		"Quanby Legal — Electronic Notarization",
	].join("\n")

	const turnNoticeHtml =
		args.role === "principal"
			? `<p style="margin:16px 0 0;padding:12px;background:rgba(124,58,237,0.12);border:1px solid rgba(124,58,237,0.35);border-radius:8px;color:#c4b5fd;font-size:13px;line-height:1.5;">
            <strong style="color:#e9d5ff;">Your link is ready.</strong> If a schedule was set for you, signing stays locked until that window opens. You will confirm the notarial statement, then complete liveness and location verification before signing.
          </p>`
			: args.role === "witness"
				? `<p style="margin:16px 0 0;padding:12px;background:rgba(124,58,237,0.12);border:1px solid rgba(124,58,237,0.35);border-radius:8px;color:#c4b5fd;font-size:13px;line-height:1.5;">
            <strong style="color:#e9d5ff;">Your link is ready.</strong> Signing stays locked until your scheduled window opens (if set) and earlier signers have finished. Open the link below to acknowledge and sign as a witness when unlocked.
          </p>`
				: `<p style="margin:16px 0 0;padding:12px;background:rgba(124,58,237,0.12);border:1px solid rgba(124,58,237,0.35);border-radius:8px;color:#c4b5fd;font-size:13px;line-height:1.5;">
            <strong style="color:#e9d5ff;">Your turn:</strong> The principal and witnesses have signed. Complete your notary signature below.
          </p>`

	const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#05060f;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#05060f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0f1117;border-radius:12px;padding:32px;color:#f1f5f9;">
          <tr><td style="text-align:center;padding-bottom:20px;">
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">${escapeHtml(signCta)}</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">Quanby Legal — ${escapeHtml(roleLabel)}</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
            <p style="margin:0 0 12px;">Hello <strong>${escapeHtml(args.recipientName)}</strong>,</p>
            <p style="margin:0 0 16px;color:#8892a4;">
              <strong style="color:#f1f5f9;">${escapeHtml(args.enpName)}</strong> invited you to sign as part of an in-person electronic notarization.
            </p>
            <p style="margin:0 0 6px;"><span style="color:#8892a4;">Document:</span> ${escapeHtml(args.documentTitle)}</p>
            <p style="margin:0;"><span style="color:#8892a4;">Type:</span> ${escapeHtml(args.notarizationTypeLabel)}</p>
            ${turnNoticeHtml}
          </td></tr>
          <tr><td style="padding:24px 0 20px;text-align:center;">
            <a href="${escapeHtml(args.signDocumentUrl)}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;">
              ${escapeHtml(signCta)}
            </a>
            <p style="margin:12px 0 0;color:#8892a4;font-size:13px;">Your session link is also in QChat — open QChat on Quanby Legal to find it.</p>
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
