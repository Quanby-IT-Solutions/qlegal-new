/**
 * Where the IEN session's ENP signs and seals a document.
 *
 * A QSign document in an in-person IEN session is sealed from /ien-session: the ENP's full-size
 * signing modal there runs the presence check and the once-per-session notarial certification.
 * The old /appointments/:id/ien-sign?role=enp page stays for DocOnChain and other providers, and
 * for additional ENPs.
 */
export function enpSignsInIenSession(args: {
	signingProvider: string | null | undefined
	sessionMode: string | null | undefined
}): boolean {
	return args.signingProvider === "qsign" && args.sessionMode === "in_person"
}

/** `/ien-session?appointmentId=…&documentFileId=…&action=enp-sign` (see the web's ien-session deep link). */
export function buildIenSessionEnpSignPath(appointmentId: string, documentFileId: string): string {
	const params = new URLSearchParams({ appointmentId, documentFileId, action: "enp-sign" })
	return `/ien-session?${params.toString()}`
}

/** The ENP's sign link for one document: the /ien-session deep link, or the old page. */
export function resolveEnpSignDocumentUrl(args: {
	appBaseUrl: string
	appointmentId: string
	documentFileId: string
	signingProvider: string | null | undefined
	sessionMode: string | null | undefined
	legacyUrl: () => string
}): string {
	if (!enpSignsInIenSession(args)) return args.legacyUrl()
	return `${args.appBaseUrl.replace(/\/$/, "")}${buildIenSessionEnpSignPath(args.appointmentId, args.documentFileId)}`
}
