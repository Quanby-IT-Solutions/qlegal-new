import {
	doconchainPlotWorkspaceUrlHasEmbeddedParams,
	normalizeDoconchainPlotWorkspaceUrl,
} from "@repo/contracts"

import { isDocusignEmbeddedReturnPath } from "./docusign-return-path"
import { closeDoconchainTab, navigateDoconchainTab } from "./open-doconchain-plot-window"

export const PLOT_OPEN_ERROR_TOAST = "Couldn't open the plotter, please try again."
export const PLOT_REOPEN_LOADING_TOAST = "Reopening plotter…"
export const PLOT_REOPEN_SUCCESS_TOAST = "Plotter reopened"

export type GuardDoconchainPlotLinkResult =
	| { ok: true; url: string }
	| { ok: false }

export type PlotOpenWindowHelpers = {
	navigate: (tab: Window, url: string) => void
	close: (tab: Window | null) => void
}

function isDocusignEmbeddedViewUrl(link: string): boolean {
	try {
		const host = new URL(link.trim()).hostname.toLowerCase()
		if (
			host === "docusign.com" ||
			host.endsWith(".docusign.com") ||
			host === "docusign.net" ||
			host.endsWith(".docusign.net")
		) {
			return true
		}
		return isDocusignEmbeddedReturnPath(link)
	} catch {
		return isDocusignEmbeddedReturnPath(link)
	}
}

function isDoconchainHostname(link: string): boolean {
	try {
		const host = new URL(link.trim()).hostname.toLowerCase()
		return host === "doconchain.com" || host.endsWith(".doconchain.com")
	} catch {
		return false
	}
}

/**
 * Normalize a minted plot URL and decide whether it is safe to open.
 * Missing embedded workspace params are added when the URL looks like a
 * DocOnChain plot link. Invalid or non-DocOnChain URLs must not be opened.
 */
export function guardDoconchainPlotLinkForOpen(
	link: string | null | undefined
): GuardDoconchainPlotLinkResult {
	const trimmed = link?.trim() ?? ""
	if (!trimmed) return { ok: false }

	if (isDocusignEmbeddedViewUrl(trimmed)) {
		return { ok: true, url: trimmed }
	}

	if (!/^https?:\/\//i.test(trimmed)) return { ok: false }

	try {
		const normalized = normalizeDoconchainPlotWorkspaceUrl(trimmed)
		if (!isDoconchainHostname(normalized)) return { ok: false }
		if (!doconchainPlotWorkspaceUrlHasEmbeddedParams(normalized)) return { ok: false }
		return { ok: true, url: normalized }
	} catch {
		return { ok: false }
	}
}

/**
 * Navigate a pre-opened tab to a guarded plot URL, or close it immediately
 * if the link is not safe to open (popup-blocker-safe pending-tab pattern).
 */
export function applyGuardedPlotLinkToPendingTab(
	tab: Window,
	link: string | null | undefined,
	helpers: PlotOpenWindowHelpers = {
		navigate: navigateDoconchainTab,
		close: closeDoconchainTab,
	}
): GuardDoconchainPlotLinkResult {
	const result = guardDoconchainPlotLinkForOpen(link)
	if (!result.ok) {
		helpers.close(tab)
		return result
	}
	helpers.navigate(tab, result.url)
	return result
}

export function closeOpenPlotterWindow(
	win: Window | null | undefined,
	close: (tab: Window | null) => void = closeDoconchainTab
): void {
	if (win) close(win)
}

export function isPlotterWindowOpen(win: Window | null | undefined): boolean {
	return Boolean(win && !win.closed)
}
