function plotLinkHasSessionToken(url: URL): boolean {
	return (
		url.searchParams.has("token") ||
		url.searchParams.has("api_token") ||
		url.searchParams.has("apiToken")
	)
}

function isDoconchainShortPlotLink(link: string): boolean {
	try {
		return new URL(link.trim()).hostname === "link.doconchain.com"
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
		plotLinkHasSessionToken(url)

	if (!looksLikePlotLink) return url.toString()

	if (url.searchParams.get("api") !== "true") {
		url.searchParams.set("api", "true")
	}
	if (!url.searchParams.has("user_type")) {
		url.searchParams.set("user_type", "ENTERPRISE_API")
	}
	if (!url.searchParams.has("rm")) {
		url.searchParams.set("rm", "true")
	}
	if (!url.searchParams.has("page")) {
		url.searchParams.set("page", "1")
	}
	return url.toString()
}

function isDoconchainPlotWorkspaceUrlReady(link: string): boolean {
	if (isDoconchainShortPlotLink(link)) return true

	try {
		const url = new URL(link.trim())
		if (url.searchParams.get("api") !== "true") return false
		if (url.searchParams.get("user_type") !== "ENTERPRISE_API") return false
		if (url.searchParams.get("rm") !== "true") return false
		if (!plotLinkHasSessionToken(url)) return false
		if (url.searchParams.get("signer_role")?.trim().toLowerCase() === "viewer") return false
		return true
	} catch {
		return false
	}
}

/** Normalize and validate a plot link before opening DocOnChain in a new tab. */
export function ensureDoconchainPlotLinkForOpen(link: string): string {
	const trimmed = link.trim()
	if (!trimmed) {
		throw new Error("DocOnChain plot link is empty")
	}

	if (isDoconchainShortPlotLink(trimmed)) return trimmed

	const normalized = normalizeDoconchainPlotLink(trimmed)
	if (!isDoconchainPlotWorkspaceUrlReady(normalized)) {
		throw new Error(
			"DocOnChain plot link is missing API workspace parameters. Try Plot Signature Fields again."
		)
	}

	return normalized
}
