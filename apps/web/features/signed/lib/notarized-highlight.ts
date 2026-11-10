import type { SignedDocument } from "@repo/contracts"

/** How long the arrival highlight stays fully visible before it fades. */
export const NOTARIZED_HIGHLIGHT_MS = 3_000

/** Visible, non-color label shown with the arrival highlight. */
export const NOTARIZED_HIGHLIGHT_LABEL = "Highlighted"

export type NotarizedHighlightRequest = {
	appointmentId: string | null
	documentFileId: string | null
}

/** What to emphasize on the Notarized page. `none` reveals nothing. */
export type NotarizedHighlightTarget =
	| { kind: "none" }
	| { kind: "session"; appointmentId: string }
	| { kind: "document"; appointmentId: string; documentFileId: string }

type SignedHighlightIdentity = Pick<SignedDocument, "appointmentId" | "documentFileId">

function cleanParam(value: string | null): string | null {
	const trimmed = value?.trim()
	return trimmed ? trimmed : null
}

function searchParamsFrom(
	search: Pick<URLSearchParams, "get"> | string
): Pick<URLSearchParams, "get"> {
	if (typeof search !== "string") return search
	const withoutHash = search.split("#")[0] ?? ""
	const query = withoutHash.includes("?")
		? withoutHash.slice(withoutHash.indexOf("?") + 1)
		: withoutHash.replace(/^\?/, "")
	return new URLSearchParams(query)
}

/**
 * Read a Notarized deep link.
 *
 * `appointmentId` highlights that booking's card. `documentFileId` narrows it to one file.
 * A composite `id` (`appointmentId:documentFileId`) is accepted when `appointmentId` is absent,
 * matching `SignedDocument.id`. The highlight itself is applied only when the caller's
 * `signed.listDocuments` result contains the same ids.
 */
export function parseNotarizedHighlightSearch(
	search: Pick<URLSearchParams, "get"> | string
): NotarizedHighlightRequest {
	const params = searchParamsFrom(search)
	const appointmentId = cleanParam(params.get("appointmentId"))
	const documentFileId = cleanParam(params.get("documentFileId"))
	if (appointmentId) return { appointmentId, documentFileId }

	const composite = cleanParam(params.get("id"))
	if (!composite) return { appointmentId: null, documentFileId: null }
	const splitAt = composite.indexOf(":")
	if (splitAt <= 0 || splitAt >= composite.length - 1) {
		return { appointmentId: null, documentFileId: null }
	}
	return {
		appointmentId: composite.slice(0, splitAt),
		documentFileId: documentFileId ?? composite.slice(splitAt + 1),
	}
}

/**
 * Decide which card to highlight from ids the signed list actually returned.
 * An unknown or another client's id is not in that list, so the target is `none`.
 */
export function resolveNotarizedHighlight(
	request: NotarizedHighlightRequest,
	documents: readonly SignedHighlightIdentity[]
): NotarizedHighlightTarget {
	const appointmentId = request.appointmentId
	if (!appointmentId) return { kind: "none" }
	const owned = documents.filter(document => document.appointmentId === appointmentId)
	if (owned.length === 0) return { kind: "none" }
	if (request.documentFileId) {
		const ownsFile = owned.some(document => document.documentFileId === request.documentFileId)
		if (!ownsFile) return { kind: "none" }
		return {
			kind: "document",
			appointmentId,
			documentFileId: request.documentFileId,
		}
	}
	return { kind: "session", appointmentId }
}

/** Client booking-details link. One link per booking; the card for that appointment is highlighted. */
export function notarizedDocumentHref(appointmentId: string, documentFileId?: string): string {
	const params = new URLSearchParams()
	params.set("appointmentId", appointmentId)
	if (documentFileId) params.set("documentFileId", documentFileId)
	return `/notarized?${params.toString()}`
}

export function notarizedHighlightAnnouncement(input: {
	kind: "session" | "document"
	documentTitle?: string
}): string {
	if (input.kind === "document" && input.documentTitle?.trim()) {
		return `Highlighted notarized document, ${input.documentTitle.trim()}.`
	}
	return "Highlighted notarized documents for this booking."
}

export function prefersReducedMotion(): boolean {
	if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}
