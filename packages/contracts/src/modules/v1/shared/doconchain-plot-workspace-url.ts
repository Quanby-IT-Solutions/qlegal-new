/**
 * Shared DocOnChain plot-workspace URL helper.
 * POST /projects/:uuid/link often returns a one-time `link.doconchain.com/…` URL
 * whose redirect target omits `api=true`. Without that flag, DocOnChain opens the
 * full enterprise app shell instead of the embedded plotter. Apply the flag on
 * both long app URLs and short links (query params are forwarded on redirect)
 * so every mint/serve/open path produces the same embedded plotter URL.
 */

export function isDoconchainShortPlotLink(link: string): boolean {
	try {
		return new URL(link.trim()).hostname === "link.doconchain.com"
	} catch {
		return false
	}
}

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

function looksLikeDoconchainPlotLink(url: URL): boolean {
	return (
		isDoconchainShortPlotLink(url.toString()) ||
		url.searchParams.get("user_type") === "ENTERPRISE_API" ||
		url.searchParams.get("signer_role")?.trim().toLowerCase() === "signer" ||
		plotLinkHasSessionToken(url) ||
		plotLinkHasPathSession(url)
	)
}

/**
 * Force the embedded API plotter query params. `URLSearchParams.set` overwrites,
 * so a URL that already has `api=true` is not duplicated.
 */
export function normalizeDoconchainPlotWorkspaceUrl(link: string): string {
	const url = new URL(link.trim())
	if (!looksLikeDoconchainPlotLink(url)) return url.toString()
	if (!url.searchParams.has("page")) {
		url.searchParams.set("page", "1")
	}
	url.searchParams.set("api", "true")
	url.searchParams.set("user_type", "ENTERPRISE_API")
	url.searchParams.set("rm", "true")
	return url.toString()
}

export function doconchainPlotWorkspaceUrlHasEmbeddedParams(link: string): boolean {
	try {
		const url = new URL(link.trim())
		return (
			url.searchParams.get("api") === "true" &&
			url.searchParams.get("user_type") === "ENTERPRISE_API" &&
			url.searchParams.get("rm") === "true"
		)
	} catch {
		return false
	}
}
