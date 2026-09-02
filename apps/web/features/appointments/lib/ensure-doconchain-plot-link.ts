import { isDocusignEmbeddedReturnPath } from "./docusign-return-path"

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

/**
 * Open the plot URL prepared by the backend (edit-draft API + short-link expand).
 * Do not rewrite query params — DocOnChain returns the correct ENTERPRISE_API workspace.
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

	if (isDoconchainShortPlotLink(trimmed)) {
		throw new Error(
			"DocOnChain plot link is not ready (short link). Try Plot Signature Fields again."
		)
	}

	return trimmed
}
