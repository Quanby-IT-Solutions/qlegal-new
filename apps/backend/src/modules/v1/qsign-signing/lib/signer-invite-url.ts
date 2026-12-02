/**
 * The link handed back to the ENP after a signer email correction (QUA-713).
 *
 * The invite secret rides in the query string, so this value is returned once
 * to the actor who made the correction and is never logged or emailed from
 * here (FEAT-007 owns delivery). A meeting slot points at the appointment's
 * ceremony page; a standalone QuickSign slot points at the project.
 */
export function signerInviteUrl(args: {
	appBaseUrl: string
	appointmentId: string | null
	quicksignProjectId: string
	documentFileObjectId?: string | null
	recipientId: string
	inviteToken: string
}): string {
	const base = args.appBaseUrl.replace(/\/$/, "")
	const params = new URLSearchParams({
		recipientId: args.recipientId,
		inviteToken: args.inviteToken,
	})
	if (args.appointmentId) {
		if (args.documentFileObjectId) params.set("documentFileId", args.documentFileObjectId)
		return `${base}/appointments/${encodeURIComponent(args.appointmentId)}/qsign-sign?${params.toString()}`
	}
	params.set("projectId", args.quicksignProjectId)
	// The protected QuickSign layout runs before its page, so preserve the invite through signup.
	return `${base}/register?redirect=${encodeURIComponent(`/quicksign?${params.toString()}`)}`
}

/** A log-safe form of an invite link: the secret is replaced, the rest stays readable. */
export function redactInviteUrl(url: string): string {
	try {
		const parsed = new URL(url)
		const nested = parsed.searchParams.get("redirect")
		if (nested?.startsWith("/")) {
			parsed.searchParams.set("redirect", nested.replace(/([?&]inviteToken=)[^&]*/i, "$1REDACTED"))
			return parsed.toString()
		}
	} catch {
		/* Direct link redaction below also works for relative URLs. */
	}
	return url.replace(/([?&]inviteToken=)[^&]*/i, "$1REDACTED")
}
