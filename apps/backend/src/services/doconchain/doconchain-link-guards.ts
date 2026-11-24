/**
 * Plot workspace URLs (`user_type=ENTERPRISE_API` + `rm=true`) must never be
 * opened as a principal/witness signing link.
 */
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

/**
 * Vault / ORIGINAL view URLs (password unlock for encrypted PDFs) are not signing pads.
 * Opening these after "Sign as notary" looks like verification but never records the seal.
 */
export function isDoconchainVaultViewLink(link: string): boolean {
	try {
		const url = new URL(link.trim())
		const path = url.pathname.toLowerCase()
		if (path.includes("/vault")) return true
		const tab = (url.searchParams.get("tab") ?? "").trim().toUpperCase()
		if (tab === "ORIGINAL" || tab === "COMPLETED" || tab === "SIGNED") return true
		return false
	} catch {
		return false
	}
}
