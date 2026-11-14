import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"

import { normalizeIpv4, resolvePublicClientIpv4 } from "./client-ipv4"

export interface EffectiveClientIpResult {
	/** IP used for VPN / country checks. */
	ip: string | null
	headerIp: string | null
	browserIp: string | null
	/**
	 * Both header and browser public IPs are known and differ. Not proof of a VPN:
	 * multi-WAN / load-balanced networks (offices, malls, hotels) egress per-connection
	 * through different ISPs, so callers must check both IPs instead of blocking.
	 */
	ipPathMismatch: boolean
}

/**
 * Immediate peers allowed to supply a forwarded client address.
 * Loopback covers the local Next.js proxy. RFC1918 covers the Docker edge and
 * a private load balancer in front of the checked-in nginx.
 */
export const DEFAULT_TRUSTED_PROXY_CIDRS = [
	"127.0.0.0/8",
	"10.0.0.0/8",
	"172.16.0.0/12",
	"192.168.0.0/16",
] as const

export const DEFAULT_TRUSTED_PROXY_HOPS = 1

export interface TrustedProxyConfig {
	/** Rightmost X-Forwarded-For entries written by our own proxies. Default 1. */
	hops?: number
	/**
	 * CIDRs that may supply forwarded headers. Empty or omitted uses
	 * {@link DEFAULT_TRUSTED_PROXY_CIDRS}.
	 */
	cidrs?: readonly string[]
}

interface ParsedCidr {
	network: number
	mask: number
}

function ipv4ToInt(ip: string): number | null {
	const normalized = normalizeIpv4(ip)
	const parts = normalized.split(".")
	if (parts.length !== 4) return null
	let value = 0
	for (const part of parts) {
		if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null
		const octet = Number(part)
		if (octet > 255) return null
		value = (value * 256 + octet) >>> 0
	}
	return value
}

function parseCidr(cidr: string): ParsedCidr | null {
	const [address, bitsRaw] = cidr.trim().split("/")
	if (!address) return null
	const ip = ipv4ToInt(address)
	if (ip === null) return null
	const bits = bitsRaw === undefined || bitsRaw === "" ? 32 : Number(bitsRaw)
	if (!Number.isInteger(bits) || bits < 0 || bits > 32) return null
	const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
	return { network: (ip & mask) >>> 0, mask }
}

function resolveTrustedProxy(config?: TrustedProxyConfig): { hops: number; cidrs: ParsedCidr[] } {
	const hops =
		config?.hops !== undefined && Number.isFinite(config.hops) && config.hops >= 1
			? Math.min(8, Math.floor(config.hops))
			: DEFAULT_TRUSTED_PROXY_HOPS
	const raw = config?.cidrs?.map(entry => entry.trim()).filter(Boolean)
	const list = raw && raw.length > 0 ? raw : [...DEFAULT_TRUSTED_PROXY_CIDRS]
	return { hops, cidrs: list.map(parseCidr).filter((entry): entry is ParsedCidr => entry !== null) }
}

function isTrustedProxyAddress(ip: string, cidrs: ParsedCidr[]): boolean {
	const trimmed = ip.trim()
	if (trimmed === "::1") {
		return cidrs.some(entry => (ipv4ToInt("127.0.0.1")! & entry.mask) === entry.network)
	}
	const value = ipv4ToInt(trimmed)
	if (value === null) return false
	return cidrs.some(entry => (value & entry.mask) >>> 0 === entry.network)
}

function forwardedHops(req: Request): string[] {
	const xff = req.headers["x-forwarded-for"]
	if (typeof xff !== "string") return []
	return xff
		.split(",")
		.map(hop => hop.trim())
		.filter(Boolean)
}

/**
 * Client address from the trusted proxy chain.
 *
 * `cf-connecting-ip` is ignored: this stack has no Cloudflare, and the header is
 * client-supplied. The leftmost X-Forwarded-For entry is ignored for the same reason.
 * Checked-in nginx sets `X-Real-IP` to `$remote_addr` and appends that same address
 * with `$proxy_add_x_forwarded_for`, so with one trusted hop the rightmost entry is
 * the client the edge saw. When that hop is itself a trusted proxy (a private load
 * balancer in front of nginx), walk left to the first address outside the CIDRs.
 *
 * Forwarded headers are trusted only when the immediate TCP peer is in the CIDR
 * list. A public peer cannot spoof the address by sending headers.
 */
export function getLocationClientIp(req: Request, config?: TrustedProxyConfig): string | null {
	const { hops, cidrs } = resolveTrustedProxy(config)
	const socketIp = req.socket?.remoteAddress
	const peerTrusted = typeof socketIp === "string" && isTrustedProxyAddress(socketIp, cidrs)

	if (peerTrusted) {
		const forwarded = clientIpFromForwardedHeaders(req, hops, cidrs)
		if (forwarded) return forwarded
	}

	if (typeof socketIp === "string" && socketIp.trim()) return normalizeIpv4(socketIp)
	if (typeof req.ip === "string" && req.ip.trim()) return normalizeIpv4(req.ip)
	return null
}

function clientIpFromForwardedHeaders(
	req: Request,
	hops: number,
	cidrs: ParsedCidr[]
): string | null {
	const hopsList = forwardedHops(req)
	let fromXff: string | null = null
	if (hopsList.length >= hops) {
		fromXff = hopsList[hopsList.length - hops] ?? null
	} else if (hopsList.length > 0) {
		fromXff = hopsList[hopsList.length - 1] ?? null
	}

	if (fromXff && isTrustedProxyAddress(fromXff, cidrs)) {
		for (let index = hopsList.length - 1; index >= 0; index -= 1) {
			const hop = hopsList[index]
			if (hop && !isTrustedProxyAddress(hop, cidrs)) {
				fromXff = hop
				break
			}
		}
	}

	const real = req.headers["x-real-ip"]
	if (hops === 1 && typeof real === "string" && real.trim()) {
		const realIp = normalizeIpv4(real)
		const rightmost = hopsList.length > 0 ? normalizeIpv4(hopsList[hopsList.length - 1]!) : ""
		// nginx overwrites both to $remote_addr, so they match. A disagreeing
		// X-Real-IP is client-supplied and must not win over the appended hop.
		if ((!rightmost || realIp === rightmost) && !isTrustedProxyAddress(realIp, cidrs)) {
			return realIp
		}
	}

	return fromXff ? normalizeIpv4(fromXff) : null
}

/**
 * Resolve the client IP for VPN checks.
 *
 * Local dev routes API calls through Next.js (`localhost:3001` → Nest), which
 * bypasses browser VPN tunnels — the server only sees `127.0.0.1`. The browser
 * reports its real egress IP via `browserPublicIp` (ipify / WebRTC) so VPN
 * detection still works.
 */
export function resolveEffectiveClientIp(
	req: Request,
	browserPublicIp?: string | null,
	config?: TrustedProxyConfig
): EffectiveClientIpResult {
	return combineClientIps(getLocationClientIp(req, config), browserPublicIp)
}

/**
 * Same as {@link resolveEffectiveClientIp} but the header-side address comes from `getClientIp`
 * (one trusted proxy hop, right-most `X-Forwarded-For` entry), which takes no configuration and
 * ignores `cf-connecting-ip` and `x-real-ip` outright. Used by the upload gate, which is
 * server-enforced. Since dev hardened `getLocationClientIp` (trusted proxy CIDRs and hop count)
 * the two agree on a simple one-hop deployment; this one stays the stricter, config-free variant.
 */
export function resolveHardenedEffectiveClientIp(
	req: Request,
	browserPublicIp?: string | null
): EffectiveClientIpResult {
	const hop = getClientIp(req)
	return combineClientIps(hop === "unknown" ? null : hop, browserPublicIp)
}

function combineClientIps(
	rawHeader: string | null,
	browserPublicIp?: string | null
): EffectiveClientIpResult {
	const headerIp = rawHeader ? normalizeIpv4(rawHeader) : null
	const headerPublic = headerIp && resolvePublicClientIpv4([headerIp]) ? headerIp : null

	const browserRaw = browserPublicIp?.trim() ? normalizeIpv4(browserPublicIp.trim()) : null
	const browserIp = browserRaw && resolvePublicClientIpv4([browserRaw]) ? browserRaw : null

	const ipPathMismatch = Boolean(headerPublic && browserIp && headerPublic !== browserIp)
	const ip = headerPublic ?? browserIp ?? headerIp

	return { ip, headerIp: headerPublic ?? headerIp, browserIp, ipPathMismatch }
}
