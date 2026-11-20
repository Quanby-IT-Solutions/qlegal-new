import type { QuicksignProject } from "@repo/contracts"

import { isResumableQuicksignProject } from "./quicksign-session"

/**
 * /ien-session deep link: `/ien-session?appointmentId=…&documentFileId=…&action=enp-sign`.
 *
 * The old /appointments/:id/ien-sign?role=enp page and the ENP's "your turn" email send the
 * session's ENP here for QSign documents in an in-person session, so they can open the standalone
 * signing tab after the session's presence check + once-per-session notarial certification. The
 * backend builds the same URL (apps/backend/.../quicksign/lib/ien-enp-sign-link.ts).
 */
export const IEN_SESSION_PATH = "/ien-session"
export const IEN_SESSION_ENP_SIGN_ACTION = "enp-sign"

export type IenSessionDeepLink = {
	appointmentId: string
	documentFileId: string | null
	/** "enp-sign": select that document's ENP signing step once it is ready. */
	action: typeof IEN_SESSION_ENP_SIGN_ACTION | null
}

export function buildIenSessionHref(link: {
	appointmentId: string
	documentFileId?: string | null
	action?: IenSessionDeepLink["action"]
}): string {
	const params = new URLSearchParams({ appointmentId: link.appointmentId })
	if (link.documentFileId) params.set("documentFileId", link.documentFileId)
	if (link.action) params.set("action", link.action)
	return `${IEN_SESSION_PATH}?${params.toString()}`
}

export function parseIenSessionDeepLink(
	search: string | URLSearchParams | null | undefined
): IenSessionDeepLink | null {
	if (!search) return null
	const params = typeof search === "string" ? new URLSearchParams(search) : search
	const appointmentId = params.get("appointmentId")?.trim()
	if (!appointmentId) return null
	const documentFileId = params.get("documentFileId")?.trim() || null
	const action =
		params.get("action") === IEN_SESSION_ENP_SIGN_ACTION ? IEN_SESSION_ENP_SIGN_ACTION : null
	return { appointmentId, documentFileId, action }
}

/** The deep link in the current URL (client only). */
export function readIenSessionDeepLink(): IenSessionDeepLink | null {
	if (typeof window === "undefined") return null
	if (window.location.pathname !== IEN_SESSION_PATH) return null
	return parseIenSessionDeepLink(window.location.search)
}

/** Drop `action` from the URL so a reload or Back does not reopen the signing modal. */
export function clearIenSessionDeepLinkAction(): void {
	if (typeof window === "undefined") return
	const url = new URL(window.location.href)
	if (!url.searchParams.has("action")) return
	url.searchParams.delete("action")
	window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
}

/** The resumable QuickSign project the deep link points at: that document, else that appointment. */
export function pickDeepLinkedProject(
	projects: QuicksignProject[],
	link: IenSessionDeepLink | null
): QuicksignProject | null {
	if (!link) return null
	const inAppointment = projects.filter(
		p => p.appointmentId === link.appointmentId && isResumableQuicksignProject(p)
	)
	if (!inAppointment.length) return null
	if (link.documentFileId) {
		const exact = inAppointment.find(p => p.documentFileId === link.documentFileId)
		if (exact) return exact
	}
	return inAppointment[0] ?? null
}

/** Whether a document card is the deep link's target. */
export function isIenSessionDeepLinkTarget(
	link: IenSessionDeepLink | null,
	doc: { appointmentId: string | null | undefined; documentFileId: string | null | undefined }
): boolean {
	if (!link?.documentFileId || !doc.documentFileId) return false
	if (doc.appointmentId && doc.appointmentId !== link.appointmentId) return false
	return doc.documentFileId === link.documentFileId
}

/**
 * Old ENP page → /ien-session: the viewer is the appointment's ENP (not an additional ENP),
 * the session is in person and the document is signed with QSign (live or pre-signed).
 */
export function shouldRedirectEnpToIenSession(args: {
	viewerIsAppointmentEnp: boolean
	sessionMode: string | null | undefined
	qsignSigning: boolean
	documentFileId: string | null | undefined
}): boolean {
	return Boolean(
		args.viewerIsAppointmentEnp &&
		args.sessionMode === "in_person" &&
		args.qsignSigning &&
		args.documentFileId?.trim()
	)
}
