import { isDocusignEmbeddedReturnPath } from "./docusign-return-path"

/** Same-origin App Router route shown in the pending tab while the destination link loads. */
const PENDING_TAB_URL = "/pending"

function isDocusignHostedUrl(url: string): boolean {
	try {
		const parsed = new URL(url.trim())
		const host = parsed.hostname.toLowerCase()
		if (
			host === "docusign.com" ||
			host.endsWith(".docusign.com") ||
			host === "docusign.net" ||
			host.endsWith(".docusign.net")
		) {
			return true
		}
		return isDocusignEmbeddedReturnPath(parsed.pathname)
	} catch {
		return false
	}
}

/**
 * Adobe Sign hosted views (Authoring + signing). Authoring has no postMessage
 * return path (see AdobeSignService.createEmbeddedAuthoringView) — keeping
 * the opener here is still correct/harmless for it, and required for the
 * sign step, which does postMessage back via /quicksign/adobe-sign-return.
 */
function isAdobeSignHostedUrl(url: string): boolean {
	try {
		const parsed = new URL(url.trim())
		const host = parsed.hostname.toLowerCase()
		if (host.endsWith(".adobesign.com") || host.endsWith(".echosign.com")) {
			return true
		}
		return parsed.pathname.includes("/quicksign/adobe-sign-return")
	} catch {
		return false
	}
}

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
	// DocOnChain: sever opener before cross-origin navigation (avoids blank SPA boot).
	// DocuSign / Adobe Sign: keep opener so the return page can postMessage + close.
	if (!isDocusignHostedUrl(url) && !isAdobeSignHostedUrl(url)) {
		try {
			tab.opener = null
		} catch {
			// ignore if the browser blocks the write (should be same-origin here)
		}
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
