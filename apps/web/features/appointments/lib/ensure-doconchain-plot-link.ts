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
	if (isDoconchainShortPlotLink(link)) return true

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
 * Normalize/validate a plot link before opening in a new tab (notario-aligned).
 * DocuSign/Adobe Sign embedded views and short `link.doconchain.com/…` URLs
 * pass through unchanged (including short links, for browser redirect).
 */
export function ensureDoconchainPlotLinkForOpen(link: string): string {
	const trimmed = link.trim()
	if (!trimmed) {
		throw new Error("Plot link is empty")
	}

	if (
		isDocusignEmbeddedViewUrl(trimmed) ||
		isAdobeSignEmbeddedViewUrl(trimmed) ||
		isDoconchainShortPlotLink(trimmed)
	) {
		return trimmed
	}

	if (!/^https?:\/\//i.test(trimmed)) {
		throw new Error("Plot link is not a URL")
	}

	const normalized = normalizeDoconchainPlotLink(trimmed)
	if (!isDoconchainPlotWorkspaceUrlReady(normalized)) {
		throw new Error(
			"DocOnChain plot link is missing API workspace parameters. Try Plot Signature Fields again."
		)
	}

	return normalized
}
