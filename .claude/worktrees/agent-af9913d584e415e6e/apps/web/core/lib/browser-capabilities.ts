/**
 * Client-side feature checks for older WebKit (Safari &lt; 15.4) and similar
 * environments that lack APIs our shell or third-party map embeds expect.
 */

export function canUseBroadcastChannel(): boolean {
	return typeof window !== "undefined" && typeof window.BroadcastChannel === "function"
}

export function canUseHtmlDialogElement(): boolean {
	return typeof window !== "undefined" && typeof window.HTMLDialogElement === "function"
}

/**
 * Google Maps JS / Places (and many map iframes) assume modern APIs such as
 * `HTMLDialogElement`. When missing, skip Google map UI and use a non-Google fallback.
 */
export function canUseGoogleMapsUi(): boolean {
	return canUseHtmlDialogElement() && canUseBroadcastChannel()
}

/** True when we should nudge the user toward a modern browser without blocking them. */
export function needsLegacyBrowserNotice(): boolean {
	if (typeof window === "undefined") return false
	return !canUseGoogleMapsUi()
}

/** Whether the browser exposes tab/screen capture (missing on most phones/tablets). */
export function canShareScreen(): boolean {
	return (
		typeof navigator !== "undefined" &&
		typeof navigator.mediaDevices?.getDisplayMedia === "function"
	)
}

export function shouldRequireMeetingScreenShare(requireScreenShare: boolean): boolean {
	return requireScreenShare && canShareScreen()
}
