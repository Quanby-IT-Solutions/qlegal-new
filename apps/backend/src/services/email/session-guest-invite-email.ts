export function buildSessionGuestInviteEmail(args: {
	enpName: string
	appointmentTitle: string
	intendedRoleLabel: string
	joinMeetingUrl: string
	sessionMode?: "remote" | "in_person" | "hybrid"
	appearanceMode?: "in_person" | "remote" | null
	/** Human-readable schedule so early invites still inform the signer. */
	scheduledAtLabel?: string | null
	/** Hybrid in-person uses IEN signing links; remote uses the meeting. */
	inviteKind?: "meeting" | "signing"
	/** The ENP moved this signer's time; earlier links and times no longer apply. */
	rescheduled?: boolean
}): { subject: string; html: string; text: string } {
	const inPersonHybrid =
		args.inviteKind === "signing" ||
		(args.sessionMode === "hybrid" && args.appearanceMode === "in_person")
	const scheduleLabel = args.scheduledAtLabel?.trim() || null
	const rescheduled = args.rescheduled === true

	const subject = rescheduled
		? `Updated schedule: your ${inPersonHybrid ? "signing" : "notarization session"} with ${args.enpName}${scheduleLabel ? ` — ${scheduleLabel}` : ""}`
		: inPersonHybrid
			? `${args.enpName} invited you to sign in person as ${args.intendedRoleLabel}`
			: `${args.enpName} invited you to a notarization session`

	const heading = rescheduled
		? "Your signing time was updated"
		: inPersonHybrid
			? "You're invited to sign in person"
			: "You're invited to a session"

	const rescheduleText = rescheduled
		? `${args.enpName} changed your signing time. Use the new link below — earlier invite links and times no longer apply.`
		: null

	const introText = inPersonHybrid
		? `${args.enpName} invited you to appear in person at the notary's office as ${args.intendedRoleLabel}. Use the signing link below — you do not join the video meeting. Other parties in this hybrid session may join on video.`
		: `${args.enpName} has invited you to join a notarization session as ${args.intendedRoleLabel}. You can open the link early to prepare; join the live meeting when the notary starts it.`

	const rescheduleHtml = rescheduleText
		? `<p style="margin:0 0 12px;color:#fbbf24;">${escapeHtml(rescheduleText)}</p>`
		: ""

	const introHtml = inPersonHybrid
		? `<strong style="color:#f1f5f9;">${escapeHtml(args.enpName)}</strong> invited you to appear
              <strong style="color:#f1f5f9;">in person</strong> at the notary's office as
              <strong style="color:#f1f5f9;">${escapeHtml(args.intendedRoleLabel)}</strong>.
              Use the signing link below — you do not join the video meeting.
              Other parties in this hybrid session may join on video.`
		: `<strong style="color:#f1f5f9;">${escapeHtml(args.enpName)}</strong> invited you to join as
              <strong style="color:#f1f5f9;">${escapeHtml(args.intendedRoleLabel)}</strong>.
              You can open the link early to prepare; join the live meeting when the notary starts it.`

	const scheduleText = scheduleLabel ? `Scheduled: ${scheduleLabel}` : null
	const scheduleHtml = scheduleLabel
		? `<p style="margin:12px 0 0;"><span style="color:#8892a4;">Scheduled:</span> ${escapeHtml(scheduleLabel)}</p>`
		: ""

	const ctaLabel = inPersonHybrid ? "Open signing link" : "Open meeting link"

	const footerText = inPersonHybrid
		? "Go to the notary's office. Sign in or create an account if prompted, then open this link to verify presence and sign when the notary assigns the document."
		: "Sign in or create an account if prompted. If the meeting has not started yet, wait for the notary — then open this link again to join."

	const linkPrompt = inPersonHybrid
		? "Signing link (sign in or create an account if prompted):"
		: "Meeting link (sign in or create an account if prompted):"

	const text = [
		"Hello,",
		"",
		...(rescheduleText ? [rescheduleText, ""] : []),
		introText,
		"",
		`Session: ${args.appointmentTitle}`,
		...(scheduleText ? [scheduleText, ""] : [""]),
		linkPrompt,
		args.joinMeetingUrl,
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
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">${escapeHtml(heading)}</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">Quanby Legal — Electronic Notarization</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
            <p style="margin:0 0 12px;">Hello,</p>
            ${rescheduleHtml}
            <p style="margin:0 0 16px;color:#8892a4;">
              ${introHtml}
            </p>
            <p style="margin:0;"><span style="color:#8892a4;">Session:</span> ${escapeHtml(args.appointmentTitle)}</p>
            ${scheduleHtml}
          </td></tr>
          <tr><td style="padding:24px 0 12px;text-align:center;">
            <a href="${args.joinMeetingUrl}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;">
              ${escapeHtml(ctaLabel)}
            </a>
          </td></tr>
          <tr><td style="color:#8892a4;font-size:12px;line-height:1.5;text-align:center;">
            ${escapeHtml(footerText)}
          </td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

	return { subject, html, text }
}

/** Hybrid: asks an invited signer to choose IEN (in person) or REN (video) before a link is sent. */
export function buildHybridAppearanceChoiceEmail(args: {
	enpName: string
	appointmentTitle: string
	intendedRoleLabel: string
	choiceUrl: string
	scheduledAtLabel?: string | null
	rescheduled?: boolean
}): { subject: string; html: string; text: string } {
	const scheduleLabel = args.scheduledAtLabel?.trim() || null
	const subject = args.rescheduled
		? `Updated schedule: choose how you'll sign with ${args.enpName}${scheduleLabel ? ` — ${scheduleLabel}` : ""}`
		: `${args.enpName}: choose how you'll sign as ${args.intendedRoleLabel}`
	const introText = `${args.rescheduled ? `${args.enpName} changed your signing time. ` : ""}You were added as ${args.intendedRoleLabel} to a hybrid notarization with ${args.enpName}. Choose IEN to sign in person at the notary's office, or REN to join by video. We'll email your signing or meeting link right after you choose.`

	const text = [
		"Hello,",
		"",
		introText,
		"",
		`Session: ${args.appointmentTitle}`,
		...(scheduleLabel ? [`Scheduled: ${scheduleLabel}`, ""] : [""]),
		"Choose IEN or REN (sign in or create an account if prompted):",
		args.choiceUrl,
		"",
		"Quanby Legal — Electronic Notarization",
	].join("\n")

	const scheduleHtml = scheduleLabel
		? `<p style="margin:12px 0 0;"><span style="color:#8892a4;">Scheduled:</span> ${escapeHtml(scheduleLabel)}</p>`
		: ""

	const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#05060f;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#05060f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0f1117;border-radius:12px;padding:32px;color:#f1f5f9;">
          <tr><td style="text-align:center;padding-bottom:20px;">
            <h2 style="margin:0 0 8px;color:#a78bfa;font-size:20px;">Choose how you'll sign</h2>
            <p style="margin:0;color:#8892a4;font-size:14px;">Quanby Legal — Electronic Notarization</p>
          </td></tr>
          <tr><td style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:20px;font-size:14px;line-height:1.5;">
            <p style="margin:0 0 12px;">Hello,</p>
            <p style="margin:0 0 16px;color:#8892a4;">${escapeHtml(introText)}</p>
            <p style="margin:0;"><span style="color:#8892a4;">Session:</span> ${escapeHtml(args.appointmentTitle)}</p>
            ${scheduleHtml}
          </td></tr>
          <tr><td style="padding:24px 0 12px;text-align:center;">
            <a href="${args.choiceUrl}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;">
              Choose IEN or REN
            </a>
          </td></tr>
          <tr><td style="color:#8892a4;font-size:12px;line-height:1.5;text-align:center;">
            Sign in or create an account with this email address if prompted.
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

export function formatSessionGuestRoleLabel(role: "principal" | "witness"): string {
	return role === "witness" ? "a witness" : "a principal signer"
}
