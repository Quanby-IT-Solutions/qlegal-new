function plotLinkHasSessionToken(url: URL): boolean {
	return (
		url.searchParams.has("token") ||
		url.searchParams.has("api_token") ||
		url.searchParams.has("apiToken")
	)
}

/**
 * DocOnChain sometimes puts the plot session in the path (`/O9YBBdPZx9ahKpL`) instead of
 * `?token=` / `?api_token=`. Those still open the correct ENTERPRISE_API plotter when
 * `user_type=ENTERPRISE_API` and `api=true` are present.
 */
function plotLinkHasPathSession(url: URL): boolean {
	const segments = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean)
	if (segments.length !== 1) return false
	const slug = segments[0] ?? ""
	if (!slug || slug.startsWith("plot-mock")) return false
	return /^[A-Za-z0-9_-]{6,}$/.test(slug)
}

function plotLinkHasWorkspaceSession(url: URL): boolean {
	if (plotLinkHasSessionToken(url)) return true
	const isEnterpriseApiWorkspace =
		url.searchParams.get("user_type") === "ENTERPRISE_API" &&
		url.searchParams.get("api") === "true"
	return isEnterpriseApiWorkspace && plotLinkHasPathSession(url)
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

/**
 * Signer-shell URLs look like token + api=true without ENTERPRISE_API.
 * Injecting query params does not fix a non-API-integrated project — refuse to open.
 */
function rawDoconchainPlotLinkIndicatesNonApiProject(rawLink: string): boolean {
	if (isDoconchainShortPlotLink(rawLink)) return false

	try {
		const url = new URL(rawLink.trim())
		if (
			url.searchParams.get("user_type") === "ENTERPRISE_API" &&
			(url.searchParams.get("rm") === "true" || plotLinkHasPathSession(url))
		) {
			return false
		}
		if (!plotLinkHasSessionToken(url) && !plotLinkHasPathSession(url)) return false
		const signerRole = url.searchParams.get("signer_role")?.trim().toLowerCase()
		if (signerRole && signerRole !== "signer") return false
		return url.searchParams.get("user_type") !== "ENTERPRISE_API"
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

/**
 * Prefer path-session ENTERPRISE_API URLs (no query tokens). Token sessions often rewrite into
 * the Create Project shell even when `user_type` was present on the first navigation.
 */
function preferEnterpriseApiPlotOpenUrl(link: string): string {
	const url = new URL(normalizeDoconchainPlotLink(link))
	const isEnterpriseApi =
		url.searchParams.get("user_type") === "ENTERPRISE_API" &&
		url.searchParams.get("api") === "true"
	if (isEnterpriseApi && plotLinkHasPathSession(url)) {
		url.searchParams.delete("token")
		url.searchParams.delete("api_token")
		url.searchParams.delete("apiToken")
	}
	return url.toString()
}

function isDoconchainPlotWorkspaceUrlReady(link: string): boolean {
	// Backend must expand short links — opening them lands on the signer shell without ENTERPRISE_API.
	if (isDoconchainShortPlotLink(link)) return false

	try {
		const url = new URL(link.trim())
		if (url.searchParams.get("api") !== "true") return false
		if (url.searchParams.get("user_type") !== "ENTERPRISE_API") return false
		if (url.searchParams.get("rm") !== "true") return false
		if (!plotLinkHasWorkspaceSession(url)) return false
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

	if (isDocusignEmbeddedViewUrl(trimmed)) {
		return trimmed
	}

	if (isDoconchainShortPlotLink(trimmed)) {
		throw new Error(
			"DocOnChain plot link is not ready (short link). Try Plot Signature Fields again."
		)
	}

	if (rawDoconchainPlotLinkIndicatesNonApiProject(trimmed)) {
		throw new Error(
			"DocOnChain plot link is missing ENTERPRISE_API workspace parameters. Recreate the signing project, then try Plot Signature Fields again."
		)
	}

	const normalized = preferEnterpriseApiPlotOpenUrl(trimmed)
	if (!isDoconchainPlotWorkspaceUrlReady(normalized)) {
		throw new Error(
			"DocOnChain plot link is missing API workspace parameters. Try Plot Signature Fields again."
		)
	}

	return normalized
}
