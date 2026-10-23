import { Logger } from "@nestjs/common"

import {
	recordLocationAdvisorySignal,
	withReputationMetrics,
} from "@/common/metrics/observe-location-verdict"
import { env } from "@/config/env.config"

import { createIpReputationCache } from "./ip-reputation-cache"

const log = new Logger("LocationProxyCheck")

export interface ProxyCheckIpData {
	status?: "ok" | "error"
	proxy?: "yes" | "no"
	type?: string
	/** Full country name ("Philippines") — display only, never a code comparison. */
	country?: string
	/** ISO-3166-1 alpha-2 code ("PH"). Only present when `asn=1` is requested. */
	isocode?: string
	asn?: string
	provider?: string
	organisation?: string
	[extra: string]: unknown
}

interface ProxyCheckResponse {
	status?: string
	message?: string
	[ip: string]: ProxyCheckIpData | string | undefined
}

export interface VpnCheckResult {
	checked: boolean
	isVpn: boolean
	ipData: ProxyCheckIpData | null
	message?: string
}

const cache = createIpReputationCache<VpnCheckResult>({
	isCacheable: result => result.checked,
})

/** Drop cached verdicts — tests only. */
export function clearVpnStatusCache(): void {
	cache.clear()
}

/**
 * Authoritative VPN/proxy check via proxycheck.io.
 *
 * Without `PROXYCHECK_API_KEY` the check is skipped and `checked=false` is
 * returned. In production we additionally log a warning since the lobby gate
 * silently weakens to advisory-only signals from ip-api.com.
 */
export async function checkVpnStatus(ip: string): Promise<VpnCheckResult> {
	const key = env.PROXYCHECK_API_KEY?.trim()

	if (!key) {
		if (env.NODE_ENV === "production") {
			log.warn(
				"PROXYCHECK_API_KEY is not configured. VPN detection is disabled. " +
					"Set PROXYCHECK_API_KEY to enable hard blocking on confirmed VPN exits."
			)
		}
		return {
			checked: false,
			isVpn: false,
			ipData: null,
			message: "PROXYCHECK_API_KEY is not configured",
		}
	}

	return cache.resolve(ip, () =>
		withReputationMetrics(
			"proxycheck",
			"ip-check",
			r => r.checked,
			() => fetchVpnStatus(ip, key)
		)
	)
}

async function fetchVpnStatus(ip: string, key: string): Promise<VpnCheckResult> {
	try {
		// `asn=1` is what populates `isocode` and `type`; the key travels as a header
		// so it stays out of provider access logs and any proxy in between.
		const response = await fetch(`https://proxycheck.io/v2/${ip}?vpn=1&asn=1`, {
			headers: { Accept: "application/json", Key: key },
		})

		if (!response.ok) {
			log.error(`proxycheck.io returned status ${response.status}`)
			return { checked: false, isVpn: false, ipData: null, message: "VPN check request failed" }
		}

		const data = (await response.json()) as ProxyCheckResponse

		// Observed live: an unkeyed query (or one from an egress proxycheck distrusts)
		// returns `status: "denied"` with no IP payload. Without this branch it fell
		// through to the generic "missing IP payload" log, which sent you looking for
		// a parsing bug instead of a credential problem.
		if (data.status === "denied") {
			log.error(`proxycheck.io denied the query: ${data.message ?? "no message"}`)
			return {
				checked: false,
				isVpn: false,
				ipData: null,
				message: "VPN check access denied — check PROXYCHECK_API_KEY",
			}
		}

		const ipPayload = data[ip]

		if (!ipPayload || typeof ipPayload === "string") {
			log.error("proxycheck.io response missing IP payload")
			return { checked: false, isVpn: false, ipData: null, message: "Invalid VPN check response" }
		}

		if (ipPayload.status === "error") {
			log.error(`proxycheck.io error: ${data.message ?? "Unknown error"}`)
			return {
				checked: false,
				isVpn: false,
				ipData: null,
				message: data.message ?? "VPN check provider error",
			}
		}

		// Raw listing only. Whether it is strong enough to block is decided in
		// `vpn-detection.ts` from `type` plus corroboration, so the whole policy
		// lives in one readable place instead of half here and half there.
		const isVpn = ipPayload.proxy === "yes"

		if (isVpn) {
			recordLocationAdvisorySignal("proxycheck_listing")
			log.log(`PROXYCHECK_LISTING ip=${ip} type=${ipPayload.type} provider=${ipPayload.provider}`)
		}

		return { checked: true, isVpn, ipData: ipPayload }
	} catch (error) {
		log.error("Error checking VPN status", error)
		return { checked: false, isVpn: false, ipData: null, message: "VPN check error" }
	}
}
