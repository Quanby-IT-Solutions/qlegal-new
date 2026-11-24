/** Extract plot URL from generatePlotLink / generateMeetingDocumentPlotLink payloads. */
export function extractPlotLink(data: unknown): string | null {
	if (!data || typeof data !== "object") return null
	const root = data as Record<string, unknown>
	if (typeof root.plotLink === "string" && root.plotLink.startsWith("http")) return root.plotLink
	const nested = root.data
	if (nested && typeof nested === "object") {
		const d = nested as Record<string, unknown>
		if (typeof d.plotLink === "string" && d.plotLink.startsWith("http")) return d.plotLink
	}
	return null
}

/** True when a URL is the ENP plotter workspace, not a guest signer session. */
export function isDoconchainPlotWorkspaceLink(link: string): boolean {
	try {
		const url = new URL(link.trim())
		return (
			url.searchParams.get("user_type") === "ENTERPRISE_API" &&
			url.searchParams.get("rm") === "true"
		)
	} catch {
		return false
	}
}

/** Extract a meeting signing URL. Ignores plot payloads and plot-workspace URLs. */
export function extractMeetingSignLink(data: unknown): string | null {
	if (!data || typeof data !== "object") return null
	const root = data as Record<string, unknown>
	if (root.kind !== null && root.kind !== undefined && root.kind !== "sign") return null
	const link = extractDoconchainLink(data)
	if (!link || isDoconchainPlotWorkspaceLink(link)) return null
	return link
}

/** Extract signing URL from initiateSigning API payloads. */
export function extractDoconchainLink(data: unknown): string | null {
	if (!data || typeof data !== "object") return null
	const root = data as Record<string, unknown>
	if (typeof root.link === "string" && root.link.startsWith("http")) return root.link
	if (typeof root.signLink === "string" && root.signLink.startsWith("http")) return root.signLink
	const nested = root.data
	if (nested && typeof nested === "object") {
		const d = nested as Record<string, unknown>
		if (typeof d.link === "string" && d.link.startsWith("http")) return d.link
		if (typeof d.url === "string" && d.url.startsWith("http")) return d.url
	}
	const message = root.message
	if (message && typeof message === "object") {
		const m = message as Record<string, unknown>
		if (typeof m.link === "string" && m.link.startsWith("http")) return m.link
	}
	return null
}

/** Extract the live e-sign vendor ("doconchain" | "docusign" | "adobe_sign") from initiateSigning payloads. */
export function extractLiveSigningProvider(data: unknown): string | null {
	if (!data || typeof data !== "object") return null
	const root = data as Record<string, unknown>
	if (typeof root.provider === "string") return root.provider
	const nested = root.data
	if (nested && typeof nested === "object") {
		const d = nested as Record<string, unknown>
		if (typeof d.provider === "string") return d.provider
	}
	return null
}
