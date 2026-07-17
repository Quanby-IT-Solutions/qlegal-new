/** Same-origin App Router loading route shown in the pending tab while the plot link loads. */
const PENDING_TAB_URL = "/doconchain-loading"

/**
 * Open a loading tab synchronously from a click handler (before any `await`).
 * Popup blockers allow this because it is tied to the user gesture; the tab is
 * navigated later via {@link navigateDoconchainTab}.
 *
 * We point the tab at a real same-origin page instead of writing markup into
 * `about:blank` with `document.write`. Navigating away from a synthetic
 * `document.write()` document can leave the DocOnChain SPA rendering a blank
 * shell that only recovers after a manual refresh.
 *
 * Do not pass `noopener` — we need the Window ref and `noopener` makes
 * `window.open` return null even when the tab opens.
 */
export function openDoconchainPendingTab(): Window | null {
	return window.open(PENDING_TAB_URL, "_blank")
}

/** Navigate a pending tab opened by {@link openDoconchainPendingTab}. */
export function navigateDoconchainTab(tab: Window, url: string): void {
	// Sever the opener link *before* the cross-origin navigation begins, while
	// the tab is still on our same-origin loading page. Mutating `opener` after
	// `location` has changed races the in-flight load and can boot the
	// DocOnChain SPA into a blank page that only a manual refresh recovers.
	try {
		tab.opener = null
	} catch {
		// ignore if the browser blocks the write (should be same-origin here)
	}
	tab.location.replace(url)
}

export function closeDoconchainTab(tab: Window | null | undefined): void {
	if (!tab || tab.closed) return
	try {
		tab.close()
	} catch {
		// ignore
	}
}

/** Opens DocOnChain in a new browser tab when the URL is already known. */
export function openDoconchainTab(url: string): Window | null {
	return window.open(url, "_blank")
}

/** @deprecated Use {@link openDoconchainTab}. */
export const openDoconchainPlotTab = openDoconchainTab

/** @deprecated Use {@link openDoconchainTab}. */
export const openDoconchainPlotPopup = openDoconchainTab
