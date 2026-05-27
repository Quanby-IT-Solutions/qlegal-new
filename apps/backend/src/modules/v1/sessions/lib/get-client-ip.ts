import type { Request } from "express"

/**
 * Extract the originating client IP from common proxy headers.
 *
 * Order matches quanby-legal: Cloudflare → x-real-ip → first hop in
 * x-forwarded-for. Returns null when no header is present so callers can
 * continue without VPN checks (instead of guessing a `127.0.0.1` value that
 * would confuse downstream services).
 */
export function getLocationClientIp(req: Request): string | null {
	const headers = req.headers

	const cf = headers["cf-connecting-ip"]
	if (typeof cf === "string" && cf.trim()) return cf.trim()

	const real = headers["x-real-ip"]
	if (typeof real === "string" && real.trim()) return real.trim()

	const xff = headers["x-forwarded-for"]
	if (typeof xff === "string") {
		const first = xff
			.split(",")
			.map(ip => ip.trim())
			.filter(Boolean)[0]
		if (first) return first
	}

	const socketIp = req.socket?.remoteAddress
	if (socketIp) return socketIp

	return null
}
