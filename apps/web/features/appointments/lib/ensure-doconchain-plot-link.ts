import {
	doconchainPlotWorkspaceUrlHasEmbeddedParams,
	normalizeDoconchainPlotWorkspaceUrl,
} from "@repo/contracts"

import { isDocusignEmbeddedReturnPath } from "./docusign-return-path"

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

function isDoconchainPlotWorkspaceUrlReady(link: string): boolean {
	try {
		const url = new URL(link.trim())
		if (!doconchainPlotWorkspaceUrlHasEmbeddedParams(link)) return false
		if (url.searchParams.get("signer_role")?.trim().toLowerCase() === "viewer") return false
		return true
	} catch {
		return false
	}
}

/**
 * Normalize/validate a plot link before opening in a new tab (notario-aligned).
 * Short `link.doconchain.com/…` URLs get `api=true` (and workspace params) so
 * the redirect opens the embedded plotter, not the full DocOnChain app shell.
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

	const normalized = normalizeDoconchainPlotWorkspaceUrl(trimmed)
	if (!isDoconchainPlotWorkspaceUrlReady(normalized)) {
		throw new Error(
			"Blockchain plot link is missing API workspace parameters. Try Plot Signature Fields again."
		)
	}

	return normalized
}
