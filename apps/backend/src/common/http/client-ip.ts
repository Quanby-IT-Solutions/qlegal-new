import type { Request } from "express"

/**
 * Client IP for rate limits and audit attribution.
 *
 * Trusts exactly one upstream hop — the edge (see `trust proxy: 1` in
 * bootstrap.ts; backend has no public port per EDG-1, so the edge is always
 * the immediate peer). With one trusted proxy, the edge appends the address
 * it actually observed as the *last* entry in X-Forwarded-For; every entry to
 * its left came from the client and is spoofable. Reading the leftmost entry
 * (the old behavior) let one forged header value launder every IP-keyed limit.
 */
export function getClientIp(req: Request): string {
	const xff = req.headers["x-forwarded-for"]
	if (typeof xff === "string") {
		const hops = xff
			.split(",")
			.map(hop => hop.trim())
			.filter(Boolean)
		const trustedHop = hops.at(-1)
		if (trustedHop) return trustedHop
	}
	const socketIp = req.socket?.remoteAddress
	if (socketIp) return socketIp
	return "unknown"
}
