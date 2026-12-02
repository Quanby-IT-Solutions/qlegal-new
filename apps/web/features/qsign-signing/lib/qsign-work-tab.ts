/**
 * QSign plot/sign work opens in a separate browser tab so the session page stays available.
 * Done closes this tab and focuses the opener; BroadcastChannel refreshes the session when
 * the opener is still around.
 */

import type { QsignPlotReturnTo } from "./field-placement-access"

export const QSIGN_WORK_TAB_CHANNEL = "qlegal:qsign-work-tab"

export type QsignWorkTabKind = "plot" | "sign"

export type QsignWorkTabMessage = {
	meetingId: string
	documentId: string
	kind: QsignWorkTabKind
	at: string
	event?: "opened" | "done"
}

export const QSIGN_WORK_POPUP_BLOCKED =
	"Could not open a new tab. Allow pop-ups for this site, then try again."

export function qsignPlotHref(input: {
	meetingId: string
	documentId: string
	documentName?: string
	/** Where Complete plotting goes when the tab cannot close. Omitted means the meeting. */
	returnTo?: QsignPlotReturnTo
}): string {
	const params = new URLSearchParams({
		documentFileId: input.documentId,
	})
	const name = input.documentName?.trim()
	if (name) params.set("documentName", name)
	if (input.returnTo && input.returnTo !== "meeting") params.set("returnTo", input.returnTo)
	return `/appointments/${input.meetingId}/qsign-plot?${params.toString()}`
}

export function qsignSignHref(input: {
	meetingId: string
	documentId: string
	role: "enp" | "principal" | "witness"
}): string {
	const params = new URLSearchParams({
		documentFileId: input.documentId,
		role: input.role,
	})
	return `/appointments/${input.meetingId}/qsign-sign?${params.toString()}`
}

/** Must keep `opener` — do not pass noopener/noreferrer. */
export function openQsignWorkTab(href: string, name: string): Window | null {
	if (typeof window === "undefined") return null
	return window.open(href, name)
}

function notifyQsignWork(message: Omit<QsignWorkTabMessage, "at">): void {
	if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return
	const channel = new BroadcastChannel(QSIGN_WORK_TAB_CHANNEL)
	const payload: QsignWorkTabMessage = {
		...message,
		at: new Date().toISOString(),
	}
	channel.postMessage(payload)
	channel.close()
}

export function notifyQsignWorkOpened(message: Omit<QsignWorkTabMessage, "at" | "event">): void {
	notifyQsignWork({ ...message, event: "opened" })
}

export function notifyQsignWorkDone(message: Omit<QsignWorkTabMessage, "at" | "event">): void {
	notifyQsignWork({ ...message, event: "done" })
}

export function watchQsignWorkTab(tab: Window, onClosed: () => void): () => void {
	let stopped = false
	const interval = window.setInterval(() => {
		if (stopped || !tab.closed) return
		stopped = true
		window.clearInterval(interval)
		onClosed()
	}, 250)
	return () => {
		stopped = true
		window.clearInterval(interval)
	}
}

/**
 * Prefer close+focus opener (meeting stays). Fallback navigate to meeting
 * when the browser refuses window.close() (tab not script-opened).
 */
export function returnToMeetingSession(input: {
	meetingId: string
	documentId: string
	kind: QsignWorkTabKind
	/** Fallback page when the tab cannot close. Defaults to the meeting. */
	fallbackHref?: string
}): void {
	notifyQsignWorkDone({
		meetingId: input.meetingId,
		documentId: input.documentId,
		kind: input.kind,
	})
	try {
		if (window.opener && !window.opener.closed) {
			window.opener.focus()
		}
	} catch {
		// Cross-origin or gone opener — ignore.
	}
	window.close()
	window.setTimeout(() => {
		if (!window.closed) {
			window.location.assign(input.fallbackHref ?? `/appointments/${input.meetingId}/meeting`)
		}
	}, 250)
}

export function subscribeQsignWorkDone(
	meetingId: string,
	onMessage: (message: QsignWorkTabMessage) => void
): () => void {
	if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
		return () => undefined
	}
	const channel = new BroadcastChannel(QSIGN_WORK_TAB_CHANNEL)
	const handler = (event: MessageEvent<QsignWorkTabMessage>) => {
		const data = event.data
		if (!data || data.event === "opened" || data.meetingId !== meetingId) return
		onMessage(data)
	}
	channel.addEventListener("message", handler)
	return () => {
		channel.removeEventListener("message", handler)
		channel.close()
	}
}
