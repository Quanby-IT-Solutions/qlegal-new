import type { IpApiCheckResult } from "./ip-api-client"
import type { ProxyCheckIpData, VpnCheckResult } from "./proxycheck-client"

/**
 * proxycheck `type` values that name an anonymising *service*, which is always run
 * on rented infrastructure. A listing of this kind is trustworthy on its own.
 */
const ANONYMISER_SERVICE_TYPES = new Set(["vpn", "tor"])

/**
 * True when proxycheck's listing is strong enough to block without corroboration.
 *
 * proxycheck reports the *abuse* it observed, not the *connection* it observed, so
 * `type: SOCKS5` / `Compromised Server` / `Public Proxy` appears on ordinary
 * consumer addresses whose shared NAT pool someone else abused. Measured on live
 * data: a plain Globe Telecom fixed line (AS4775) returns
 * `proxy: yes, type: SOCKS5` while ip-api scores the same address completely clean.
 * Blocking on that alone locks out real PH subscribers with nothing to turn off.
 *
 * `VPN` and `TOR` are different: those are services, they run on datacenter ranges,
 * and the Mullvad relay sample came back `type: VPN` as expected. Those block alone.
 */
function isTrustworthyProxycheckListing(ipData: ProxyCheckIpData | null): boolean {
	const type = String(ipData?.type ?? "")
		.trim()
		.toLowerCase()
	return ANONYMISER_SERVICE_TYPES.has(type)
}

/**
 * VPN/proxy must be off before PH-only location verification runs.
 *
 * Signals, in order of trust:
 *  1. proxycheck naming an anonymiser service (`VPN`/`TOR`) — blocks alone.
 *  2. ip-api's `proxy` flag — blocks alone. Measured at 175/178 (98%) on published
 *     Mullvad relays, and it scored 0/211 PH carrier addresses, so it is both
 *     sensitive and specific enough to act on.
 *  3. A proxycheck abuse listing (SOCKS/Compromised/Public Proxy) — needs
 *     corroboration, because it lands on poisoned consumer addresses. ip-api's
 *     `hosting` flag is the corroborator: a genuine proxy service sits on rented
 *     infrastructure, a poisoned subscriber line does not.
 *
 * `ipApi.isHosting` still never blocks on its own — carrier NAT pools are labelled
 * hosting, which is what caused the original PH mobile outage.
 */
export function isVpnOrProxyActive(ipApi: IpApiCheckResult, proxycheck: VpnCheckResult): boolean {
	if (ipApi.checked && ipApi.isProxy) return true

	if (proxycheck.checked && proxycheck.isVpn) {
		if (isTrustworthyProxycheckListing(proxycheck.ipData)) return true
		// Abuse listing: only act on it if the address also looks like infrastructure.
		return ipApi.checked && ipApi.isHosting
	}

	return false
}

/** True when `value` is a usable ISO-3166-1 alpha-2 code. */
function asIsoAlpha2(value: string | null | undefined): string | null {
	const trimmed = value?.trim()
	if (!trimmed || !/^[A-Za-z]{2}$/.test(trimmed)) return null
	return trimmed.toUpperCase()
}

/**
 * Country associated with the HTTP client IP (proxycheck preferred, then ip-api).
 *
 * proxycheck returns the display name in `country` ("Philippines") and the code in
 * `isocode` ("PH") — confirmed against the live API. Only `isocode` is comparable
 * against a reverse-geocoded country code; reading `country` compared "PHILIPPINES"
 * against "PH" and reported every legitimate PH user as a VPN. A name-only payload
 * falls through to ip-api rather than being guessed at.
 */
export function resolveIpCountryCode(
	ipApi: IpApiCheckResult | null,
	proxycheckIpData: ProxyCheckIpData | null
): string | null {
	const fromProxy = asIsoAlpha2(proxycheckIpData?.isocode)
	if (fromProxy) return fromProxy

	if (ipApi?.checked) {
		const fromIpApi = asIsoAlpha2(ipApi.countryCode)
		if (fromIpApi) return fromIpApi
	}

	return null
}

export function vpnDetectionIpInfo(
	ipApi: IpApiCheckResult,
	proxycheck: VpnCheckResult
): { isp?: string; org?: string; country?: string } {
	return {
		isp: proxycheck.ipData?.provider ?? ipApi.isp ?? undefined,
		org: proxycheck.ipData?.organisation ?? ipApi.org ?? undefined,
		country: proxycheck.ipData?.country ?? ipApi.countryCode ?? undefined,
	}
}
