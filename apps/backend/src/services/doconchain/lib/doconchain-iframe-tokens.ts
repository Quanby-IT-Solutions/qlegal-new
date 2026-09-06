/**
 * Extract DocOnChain signature-iframe query tokens from a setup URL.
 * Until Monday’s API returns these as separate fields, parse from the mint URL.
 */
export function parseDoconchainIframeTokens(iframeUrl: string): {
	iframeToken: string | null
	xt: string | null
} {
	const raw = iframeUrl.trim()
	if (!raw) return { iframeToken: null, xt: null }

	let search = ""
	try {
		const u = new URL(raw)
		search = u.search
		if (!search && u.hash.includes("?")) {
			search = u.hash.slice(u.hash.indexOf("?"))
		}
	} catch {
		const q = raw.indexOf("?")
		if (q >= 0) search = raw.slice(q)
	}

	const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`)
	const pick = (...keys: string[]) => {
		for (const key of keys) {
			const v = params.get(key)?.trim()
			if (v) return v
		}
		return null
	}

	return {
		iframeToken: pick("iframe_token", "iframeToken", "iframe-token"),
		xt: pick("xt", "x_token", "x-token", "xToken"),
	}
}
