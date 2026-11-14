import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"

export type DocumentAccessRequestFacts = {
	ipAddress: string | null
	userAgent: string | null
	country: string | null
	region: string | null
	city: string | null
}

const MAX_USER_AGENT = 512
const MAX_PLACE = 120

function header(req: Request, name: string): string | null {
	const raw = req.headers[name]
	const value = Array.isArray(raw) ? raw[0] : raw
	const trimmed = typeof value === "string" ? value.trim() : ""
	return trimmed || null
}

/** Edge city headers are sometimes percent-encoded (Vercel); decode, never throw. */
function place(value: string | null): string | null {
	if (!value) return null
	let decoded = value
	try {
		decoded = decodeURIComponent(value)
	} catch {
		decoded = value
	}
	return decoded.slice(0, MAX_PLACE) || null
}

function firstHeader(req: Request, names: string[]): string | null {
	for (const name of names) {
		const value = header(req, name)
		if (value) return value
	}
	return null
}

/**
 * Who-and-where facts for one access log entry, from the request alone.
 *
 * Location is read only from headers an edge already sets (Cloudflare, Vercel,
 * CloudFront). There is deliberately no geo-IP lookup: no paid service, and no
 * request to a third party carrying the visitor's address. `XX` and `T1` are
 * Cloudflare's "unknown" and "Tor" markers, not countries.
 */
export function documentAccessRequestFacts(
	req: Request | null | undefined
): DocumentAccessRequestFacts {
	if (!req) {
		return { ipAddress: null, userAgent: null, country: null, region: null, city: null }
	}
	const ip = getClientIp(req)
	const country = firstHeader(req, [
		"cf-ipcountry",
		"x-vercel-ip-country",
		"cloudfront-viewer-country",
	])?.toUpperCase()
	return {
		ipAddress: ip && ip !== "unknown" ? ip : null,
		userAgent: header(req, "user-agent")?.slice(0, MAX_USER_AGENT) ?? null,
		country: country && country !== "XX" && country !== "T1" ? country.slice(0, 8) : null,
		region: place(
			firstHeader(req, [
				"cf-region",
				"x-vercel-ip-country-region",
				"cloudfront-viewer-country-region",
			])
		),
		city: place(firstHeader(req, ["cf-ipcity", "x-vercel-ip-city", "cloudfront-viewer-city"])),
	}
}
