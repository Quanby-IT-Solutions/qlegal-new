const PENDING_TAB_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Opening signature plotter…</title>
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1rem;
      min-height: 100vh;
      margin: 0;
      background: #fafafa;
      color: #444;
    }
    .spinner {
      width: 1.5rem;
      height: 1.5rem;
      border: 2px solid #e5e5e5;
      border-top-color: #8b30ec;
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
    }
    p { font-size: 0.875rem; margin: 0; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="spinner" aria-hidden="true"></div>
  <p role="status">Opening signature plotter…</p>
</body>
</html>`

/**
 * Open a blank tab synchronously from a click handler (before any `await`).
 * Popup blockers allow this because it is tied to the user gesture; the tab is
 * navigated later via {@link navigateDoconchainTab}.
 *
 * Do not pass `noopener` — we need the Window ref and `noopener` makes
 * `window.open` return null even when the tab opens.
 */
export function openDoconchainPendingTab(): Window | null {
	const tab = window.open("about:blank", "_blank")
	if (!tab) return null

	try {
		tab.document.open()
		tab.document.write(PENDING_TAB_HTML)
		tab.document.close()
	} catch {
		// about:blank should be same-origin; ignore if the browser blocks writes
	}

	return tab
}

/** Navigate a pending tab opened by {@link openDoconchainPendingTab}. */
export function navigateDoconchainTab(tab: Window, url: string): void {
	tab.location.replace(url)
	tab.opener = null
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
