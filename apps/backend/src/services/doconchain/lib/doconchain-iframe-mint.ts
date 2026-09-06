import { parseDoconchainIframeTokens } from "./doconchain-iframe-tokens"

export type DoconchainIframeMintResult = {
	iframeUrl: string
	iframeToken: string | null
	xt: string | null
	/** DocOnChain user uuid when present in the mint payload (iframe save needs it). */
	userUuid: string | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null
	return value as Record<string, unknown>
}

function pickStringDeep(json: unknown, keys: string[], maxDepth = 6): string | null {
	const keySet = new Set(keys.map(k => k.toLowerCase()))
	const visit = (node: unknown, depth: number): string | null => {
		if (depth > maxDepth || node == null) return null
		if (typeof node === "string") return null
		const rec = asRecord(node)
		if (!rec) {
			if (Array.isArray(node)) {
				for (const item of node) {
					const found = visit(item, depth + 1)
					if (found) return found
				}
			}
			return null
		}
		for (const [k, v] of Object.entries(rec)) {
			if (keySet.has(k.toLowerCase()) && typeof v === "string" && v.trim()) {
				return v.trim()
			}
		}
		for (const v of Object.values(rec)) {
			const found = visit(v, depth + 1)
			if (found) return found
		}
		return null
	}
	return visit(json, 0)
}

/** True when the mint URL is a short app path without iframe_token/xt (tokens appear after redirect). */
export function isDoconchainIframeShortLink(iframeUrl: string): boolean {
	const tokens = parseDoconchainIframeTokens(iframeUrl)
	if (tokens.iframeToken && tokens.xt) return false
	try {
		const u = new URL(iframeUrl.trim())
		const path = u.pathname.replace(/\/+$/, "")
		// e.g. /KH3ImiBk or /6SluLKBh — opaque short codes, not /signature/... routes
		return /^\/[A-Za-z0-9_-]{6,16}$/.test(path)
	} catch {
		return false
	}
}

/** Strip query/hash so short-link expansion uses the opaque path only. */
export function stripDoconchainIframeQuery(iframeUrl: string): string {
	try {
		const u = new URL(iframeUrl.trim())
		u.search = ""
		u.hash = ""
		return u.toString()
	} catch {
		return iframeUrl.trim()
	}
}

/**
 * Merge tokens from the mint JSON body with tokens parsed from the iframe URL.
 * Short links (e.g. `/6KmmMdoV`) often omit query tokens — DocOnChain returns them in the body instead.
 */
export function resolveDoconchainIframeMintResult(
	iframeUrl: string,
	mintJson: unknown
): DoconchainIframeMintResult {
	const fromUrl = parseDoconchainIframeTokens(iframeUrl)
	const iframeToken =
		fromUrl.iframeToken ??
		pickStringDeep(mintJson, ["iframe_token", "iframeToken", "iframe-token"])
	const xt =
		fromUrl.xt ?? pickStringDeep(mintJson, ["xt", "x_token", "x-token", "xToken", "x_token_value"])
	const userUuid =
		pickStringDeep(mintJson, ["uuid", "user_uuid", "userUuid", "user_id", "userId"]) ??
		(() => {
			try {
				const v = new URL(iframeUrl.trim()).searchParams.get("uuid")?.trim()
				return v || null
			} catch {
				return null
			}
		})()

	let url = iframeUrl.trim()
	// Ensure the embed URL carries tokens/uuid when the mint returned a bare short link.
	try {
		const u = new URL(url)
		if (iframeToken && !u.searchParams.get("iframe_token") && !u.searchParams.get("iframeToken")) {
			u.searchParams.set("iframe_token", iframeToken)
		}
		if (xt && !u.searchParams.get("xt") && !u.searchParams.get("x_token")) {
			u.searchParams.set("xt", xt)
		}
		if (userUuid && !u.searchParams.get("uuid")) {
			u.searchParams.set("uuid", userUuid)
		}
		url = u.toString()
	} catch {
		/* keep original */
	}

	return { iframeUrl: url, iframeToken, xt, userUuid }
}

/** Append / replace `uuid` on an already-resolved mint result (iframe save requires it). */
export function withDoconchainIframeUserUuid(
	result: DoconchainIframeMintResult,
	userUuid: string | null | undefined
): DoconchainIframeMintResult {
	const uuid = userUuid?.trim()
	if (!uuid) return result
	if (result.userUuid === uuid) {
		try {
			const u = new URL(result.iframeUrl)
			if (u.searchParams.get("uuid") === uuid) return result
		} catch {
			return result
		}
	}
	let url = result.iframeUrl
	try {
		const u = new URL(url)
		u.searchParams.set("uuid", uuid)
		url = u.toString()
	} catch {
		/* keep original */
	}
	return { ...result, iframeUrl: url, userUuid: uuid }
}

/** Resolve Location header against a base URL. */
export function absolutizeDoconchainRedirect(baseUrl: string, location: string): string | null {
	const loc = location.trim()
	if (!loc) return null
	if (/^https?:\/\//i.test(loc)) return loc
	if (loc.startsWith("//")) return `https:${loc}`
	try {
		return new URL(loc, baseUrl).toString()
	} catch {
		return null
	}
}
