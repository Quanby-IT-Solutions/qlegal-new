import { isDocusignEmbeddedReturnPath } from "./docusign-return-path"

function plotLinkHasSessionToken(url: URL): boolean {
	return (
		url.searchParams.has("token") ||
		url.searchParams.has("api_token") ||
		url.searchParams.has("apiToken")
	)
}

function plotLinkHasPathSession(url: URL): boolean {
	const segments = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean)
	if (segments.length !== 1) return false
	const slug = segments[0] ?? ""
	if (!slug || slug.startsWith("plot-mock")) return false
	return /^[A-Za-z0-9_-]{6,}$/.test(slug)
}

function isDoconchainShortPlotLink(link: string): boolean {
	try {
		return new URL(link.trim()).hostname === "link.doconchain.com"
	} catch {
		return false
	}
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

/** Adobe Sign embedded Authoring/signing views — pass through unchanged. */
function isAdobeSignEmbeddedViewUrl(link: string): boolean {
	try {
		const host = new URL(link.trim()).hostname.toLowerCase()
		if (host.endsWith(".adobesign.com") || host.endsWith(".echosign.com")) {
			return true
		}
		const path = new URL(link.trim()).pathname
		return path.includes("/quicksign/adobe-sign-return")
	} catch {
		return false
	}
}

/** Mirrors backend normalize — adds API plot workspace params DocOnChain sometimes omits. */
function normalizeDoconchainPlotLink(link: string): string {
	const url = new URL(link.trim())
	const looksLikePlotLink =
		url.searchParams.get("user_type") === "ENTERPRISE_API" ||
		url.searchParams.get("signer_role")?.trim().toLowerCase() === "signer" ||
		plotLinkHasSessionToken(url) ||
		plotLinkHasPathSession(url)

	if (!looksLikePlotLink) return url.toString()

	if (!url.searchParams.has("page")) {
		url.searchParams.set("page", "1")
	}
	url.searchParams.set("api", "true")
	url.searchParams.set("user_type", "ENTERPRISE_API")
	url.searchParams.set("rm", "true")
	return url.toString()
}

function isDoconchainPlotWorkspaceUrlReady(link: string): boolean {
	// FIX-120523: short links must be expanded + normalized on the backend first.
	if (isDoconchainShortPlotLink(link)) return false

	try {
		const url = new URL(link.trim())
		if (url.searchParams.get("api") !== "true") return false
		if (url.searchParams.get("user_type") !== "ENTERPRISE_API") return false
		if (url.searchParams.get("rm") !== "true") return false
		if (!plotLinkHasSessionToken(url) && !plotLinkHasPathSession(url)) return false
		if (url.searchParams.get("signer_role")?.trim().toLowerCase() === "viewer") return false
		return true
	} catch {
		return false
	}
}

/**
 * FIX-120523: true when the opened long plot URL is the minted DocOnChain project,
 * or the URL has no path slug we can judge (token-query sessions, DocuSign).
 * Unexpanded short links never match — they must not be opened.
 */
export function openedDoconchainPlotLinkMatchesProject(
	openedLink: string,
	mintedProjectUuid: string | null | undefined
): boolean {
	const expected = mintedProjectUuid?.trim()
	if (!expected) return true
	try {
		const url = new URL(openedLink.trim())
		if (url.hostname === "link.doconchain.com") return false
		if (isDocusignEmbeddedViewUrl(openedLink)) return true
		if (!plotLinkHasPathSession(url)) return true
		const slug = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean)[0] ?? ""
		return slug === expected
	} catch {
		return false
	}
}

export function extractMintedDoconchainProjectUuid(data: unknown): string | null {
	if (!data || typeof data !== "object") return null
	const root = data as Record<string, unknown>
	if (typeof root.projectUuid === "string" && root.projectUuid.trim()) {
		return root.projectUuid.trim()
	}
	const nested = root.data
	if (nested && typeof nested === "object") {
		const d = nested as Record<string, unknown>
		if (typeof d.projectUuid === "string" && d.projectUuid.trim()) return d.projectUuid.trim()
	}
	return null
}

/**
 * Normalize/validate a plot link before opening in a new tab (notario-aligned).
 * FIX-120523: never open a raw `link.doconchain.com` short link — the backend must
 * expand and add `api=true`. DocuSign/Adobe Sign embedded URLs pass through unchanged.
 */
export function ensureDoconchainPlotLinkForOpen(link: string): string {
	const trimmed = link.trim()
	if (!trimmed) {
		throw new Error("Plot link is empty")
	}

	if (isDocusignEmbeddedViewUrl(trimmed) || isAdobeSignEmbeddedViewUrl(trimmed)) {
		return trimmed
	}

	if (isDoconchainShortPlotLink(trimmed)) {
		throw new Error(
			"Blockchain plot link is a short redirect that was not expanded. Refresh the page and try Plot Signature Fields again."
		)
	}

	if (!/^https?:\/\//i.test(trimmed)) {
		throw new Error("Plot link is not a URL")
	}

	const normalized = normalizeDoconchainPlotLink(trimmed)
	if (!isDoconchainPlotWorkspaceUrlReady(normalized)) {
		throw new Error(
			"Blockchain plot link is missing API workspace parameters. Try Plot Signature Fields again."
		)
	}

	return normalized
}
