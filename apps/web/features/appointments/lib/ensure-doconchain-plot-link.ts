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

/** DocuSign embedded sender/recipient views — do not apply DocOnChain workspace params. */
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
		// Same-origin return page used after DocuSign Send / Finish.
		const path = new URL(link.trim()).pathname
		return path.includes("/quicksign/docusign-return")
	} catch {
		return false
	}
}

/** Adobe Sign embedded Authoring/signing views — do not apply DocOnChain workspace params. */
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
		plotLinkHasSessionToken(url)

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
		if (!plotLinkHasSessionToken(url)) return false
		if (url.searchParams.get("signer_role")?.trim().toLowerCase() === "viewer") return false
		return true
	} catch {
		return false
	}
}

/**
 * Normalize/validate a plot link before opening in a new tab.
 * DocuSign embedded sender views pass through; DocOnChain links keep workspace param checks.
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

	const normalized = normalizeDoconchainPlotLink(trimmed)
	if (!isDoconchainPlotWorkspaceUrlReady(normalized)) {
		throw new Error(
			"DocOnChain plot link is missing API workspace parameters. Try Plot Signature Fields again."
		)
	}

	return normalized
}
