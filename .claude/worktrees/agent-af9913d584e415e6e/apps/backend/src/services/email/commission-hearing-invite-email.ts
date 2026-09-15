export function buildCommissionHearingInviteEmail(args: {
	applicantName: string
	enaName: string
	scheduledAtLabel: string | null
	lobbyUrl: string
	instructions?: string | null
	kind?: "scheduled" | "join"
}): { subject: string; html: string; text: string } {
	const kind = args.kind ?? "join"
	const subject =
		kind === "scheduled"
			? "Your electronic notarial commission summary hearing has been scheduled"
			: "Your electronic notarial commission summary hearing is ready to join"
	const whenLine = args.scheduledAtLabel
		? `Scheduled for: ${args.scheduledAtLabel}`
		: kind === "scheduled"
			? "Your Electronic Notary Administrator scheduled your virtual summary hearing."
			: "Your Electronic Notary Administrator has opened the virtual summary hearing."
	const instructionsBlock = args.instructions?.trim()
		? [`Instructions from the ENA:`, args.instructions.trim(), ""]
		: []
	const headline =
		kind === "scheduled"
			? "Commission summary hearing scheduled"
			: "Commission summary hearing invite"
	const lead =
		kind === "scheduled"
			? `${args.enaName} scheduled your electronic notarial commission summary hearing on Quanby Legal.`
			: `${args.enaName} invited you to join your electronic notarial commission summary hearing on Quanby Legal.`

	const text = [
		`Hello ${args.applicantName},`,
		"",
		lead,
		"",
		whenLine,
		"",
		...instructionsBlock,
		"Open the hearing lobby (sign in if prompted), complete identity and location checks, then join:",
		args.lobbyUrl,
		"",
		"Quanby Legal — Electronic Notarization",
	].join("\n")

	const instructionsHtml = args.instructions?.trim()
		? `<p style="margin:16px 0 0;"><span style="color:#8892a4;">Instructions:</span> ${escapeHtml(args.instructions.trim())}</p>`
		: ""

	const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#05060f;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#05060f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0f1117;border-radius:12px;padding:32px;color:#f1f5f9;">
          <tr><td style="text-align:center;padding-bottom:20px;">
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">${escapeHtml(headline)}</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">Quanby Legal — Electronic Notarization</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
            <p style="margin:0 0 12px;">Hello ${escapeHtml(args.applicantName)},</p>
            <p style="margin:0 0 16px;color:#8892a4;">
              <strong style="color:#f1f5f9;">${escapeHtml(args.enaName)}</strong>
              ${
								kind === "scheduled"
									? ' scheduled your electronic notarial commission <strong style="color:#f1f5f9;">virtual summary hearing</strong>.'
									: ' invited you to join your electronic notarial commission <strong style="color:#f1f5f9;">virtual summary hearing</strong>.'
							}
            </p>
            <p style="margin:0;"><span style="color:#8892a4;">When:</span> ${escapeHtml(whenLine)}</p>
            ${instructionsHtml}
          </td></tr>
          <tr><td style="padding:24px 0 12px;text-align:center;">
            <a href="${args.lobbyUrl}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;">
              Open hearing lobby
            </a>
          </td></tr>
          <tr><td style="color:#8892a4;font-size:12px;line-height:1.5;text-align:center;">
            Sign in to Quanby Legal, complete the lobby liveness and location checks, then join the live hearing room.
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
