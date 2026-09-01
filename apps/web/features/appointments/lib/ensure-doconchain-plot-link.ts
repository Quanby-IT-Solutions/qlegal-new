import { isDocusignEmbeddedReturnPath } from "./docusign-return-path"

/** DocuSign embedded sender/recipient views — pass through unchanged. */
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

/**
 * Open the plot URL exactly as DocOnChain returned it (including short
 * `link.doconchain.com/…` links). No expand, inject, or strip — the browser
 * follows redirects the same way the DocOnChain API portal does.
 *
 * Callers still open `/pending` first, then navigate here when the mint returns.
 */
export function ensureDoconchainPlotLinkForOpen(link: string): string {
	const trimmed = link.trim()
	if (!trimmed) {
		throw new Error("Plot link is empty")
	}

	if (isDocusignEmbeddedViewUrl(trimmed)) {
		return trimmed
	}

	if (!/^https?:\/\//i.test(trimmed)) {
		throw new Error("Plot link is not a URL")
	}

	return trimmed
}
