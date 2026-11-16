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

export type VpnGateMode = "gps_first" | "strict"

export type VpnGateDecision = "allow" | "warn" | "block" | "inconclusive"

/**
 * Shown when gps_first lets the lobby continue to the device location.
 * The hard-block dialog uses different copy.
 */
export const GPS_FIRST_NETWORK_WARNING =
	"We couldn't confirm your location from your network. We'll check with your device location instead."

/**
 * proxycheck said this address is a VPN or TOR exit (`proxy === "yes"` and type).
 * ip-api `proxy: true` is not enough — that flag is only a warning in gps_first.
 */
export function isConfirmedAnonymiserService(proxycheck: VpnCheckResult): boolean {
	if (!proxycheck.checked || proxycheck.ipData?.proxy !== "yes") return false
	return isTrustworthyProxycheckListing(proxycheck.ipData)
}

export interface VpnProviderSummary {
	proxycheck: {
		proxy: string | null
		type: string | null
		organisation: string | null
		country: string | null
		isocode: string | null
		asn: string | null
	}
	ipApi: {
		proxy: boolean | null
		hosting: boolean | null
		org: string | null
		countryCode: string | null
	}
}

function asProxyCheckIpData(
	proxycheck: VpnCheckResult | ProxyCheckIpData | null
): ProxyCheckIpData | null {
	if (!proxycheck) return null
	const record = proxycheck as VpnCheckResult & ProxyCheckIpData
	if (typeof record.isVpn === "boolean") return record.ipData ?? null
	return record
}

export function vpnProviderSummary(
	ipApi: IpApiCheckResult | null,
	proxycheck: VpnCheckResult | ProxyCheckIpData | null
): VpnProviderSummary {
	const ipData = asProxyCheckIpData(proxycheck)
	return {
		proxycheck: {
			proxy: ipData?.proxy ?? null,
			type: ipData?.type ?? null,
			organisation: ipData?.organisation ?? null,
			country: ipData?.country ?? null,
			isocode: ipData?.isocode ?? null,
			asn: ipData?.asn ?? null,
		},
		ipApi: {
			proxy: ipApi ? ipApi.isProxy : null,
			hosting: ipApi ? ipApi.isHosting : null,
			org: ipApi?.org ?? null,
			countryCode: ipApi?.countryCode ?? null,
		},
	}
}

export interface VpnPolicyDecision {
	decision: VpnGateDecision
	reputationFlagged: boolean
	confirmedAnonymiser: boolean
	locationMismatch: boolean
	ipCountryMismatch: boolean
	gpsOutsideRequiredCountry: boolean
	reason: string
	errorCode: string | null
}

function emptyDecision(decision: VpnGateDecision, reason: string): VpnPolicyDecision {
	return {
		decision,
		reputationFlagged: false,
		confirmedAnonymiser: false,
		locationMismatch: false,
		ipCountryMismatch: false,
		gpsOutsideRequiredCountry: false,
		reason,
		errorCode: decision === "block" ? "VPN_DETECTED" : null,
	}
}

/**
 * Pre-GPS check. `gps_first` never returns `block` — a flag is a warning so the
 * lobby can ask for device location. `strict` blocks on `isVpnOrProxyActive`.
 */
export function decideQuickVpnCheck(
	ipApi: IpApiCheckResult,
	proxycheck: VpnCheckResult,
	mode: VpnGateMode
): VpnPolicyDecision {
	if (!ipApi.checked && !proxycheck.checked) {
		return emptyDecision("inconclusive", "providers_unavailable")
	}

	const confirmedAnonymiser = isConfirmedAnonymiserService(proxycheck)
	const reputationFlagged = isVpnOrProxyActive(ipApi, proxycheck) || confirmedAnonymiser
	if (!reputationFlagged) {
		return emptyDecision("allow", "clean")
	}

	const reason = confirmedAnonymiser ? "confirmed_vpn" : "reputation_flag"
	if (mode === "strict") {
		return {
			...emptyDecision("block", reason),
			reputationFlagged: true,
			confirmedAnonymiser,
			errorCode: "VPN_DETECTED",
		}
	}

	return {
		...emptyDecision("warn", reason),
		reputationFlagged: true,
		confirmedAnonymiser,
	}
}

/**
 * Why the device did not produce a comparable GPS country.
 * Omitted or `"fix"` means `gpsCountry` is the reading.
 */
export type GpsFixAvailability = "fix" | "denied" | "timeout" | "unavailable" | "failed"

const GPS_FIX_FAILURES = new Set<GpsFixAvailability>(["denied", "timeout", "unavailable", "failed"])

export interface GpsFirstVerifyInput {
	ipApi: IpApiCheckResult | null
	proxycheck: VpnCheckResult | null
	gpsCountry: string | null
	requireCountry: string
	/**
	 * Browser geolocation outcome. A failure is a location mismatch even when a
	 * stale country is also supplied. The service omits this after a successful
	 * reverse-geocode.
	 */
	gpsAvailability?: GpsFixAvailability
}

function gpsFirstWarnReason(input: {
	confirmedAnonymiser: boolean
	ipCountryMismatch: boolean
	ipApiProxy: boolean
}): string {
	if (input.confirmedAnonymiser) return "confirmed_vpn_gps_ph"
	if (input.ipCountryMismatch) return "ip_country_mismatch_gps_ph"
	if (input.ipApiProxy) return "ip_api_proxy_gps_ph"
	return "reputation_flag"
}

/**
 * gps_first location mismatch is the device, not the IP.
 *
 * A mismatch is GPS outside the required country, or no usable fix (denied,
 * timed out, unavailable, or failed). An IP country that differs from the GPS
 * country is not a mismatch.
 *
 * A usable fix inside the required country is allowed. Confirmed VPN/TOR,
 * ip-api `proxy`, and a foreign exit (WARP, iCloud Private Relay, SG, …) are
 * warnings (`confirmed_vpn_gps_ph`, `ip_country_mismatch_gps_ph`, …).
 *
 * A confirmed VPN/TOR exit still hard-blocks when GPS is outside the required
 * country or the fix never arrived. Without that confirmed type, the caller
 * keeps the existing PH-only or geolocation error.
 */
export function decideGpsFirstVerify(input: GpsFirstVerifyInput): VpnPolicyDecision {
	const proxycheck = input.proxycheck ?? { checked: false, isVpn: false, ipData: null }
	const ipApi = input.ipApi
	const confirmedAnonymiser = isConfirmedAnonymiserService(proxycheck)
	const reputationFlagged =
		confirmedAnonymiser || (ipApi ? isVpnOrProxyActive(ipApi, proxycheck) : false)

	const gpsCountry = input.gpsCountry?.trim().toUpperCase() ?? ""
	const gpsComparable = /^[A-Z]{2}$/.test(gpsCountry)
	const ipCountry = resolveIpCountryCode(ipApi, proxycheck.ipData)
	const ipCountryMismatch = Boolean(gpsComparable && ipCountry && ipCountry !== gpsCountry)
	const requireCountry = input.requireCountry.trim().toUpperCase()
	const reportedFailure = input.gpsAvailability
		? GPS_FIX_FAILURES.has(input.gpsAvailability)
		: false
	const gpsOutsideRequiredCountry = Boolean(
		!reportedFailure && gpsComparable && requireCountry && gpsCountry !== requireCountry
	)
	const gpsUnavailable = reportedFailure || !gpsComparable
	const gpsInsideRequiredCountry = !gpsUnavailable && !gpsOutsideRequiredCountry
	// IP country is intentionally not part of this. See the comment above.
	const locationMismatch = gpsOutsideRequiredCountry || gpsUnavailable

	if (confirmedAnonymiser && gpsOutsideRequiredCountry) {
		return {
			decision: "block",
			reputationFlagged: true,
			confirmedAnonymiser: true,
			locationMismatch,
			ipCountryMismatch,
			gpsOutsideRequiredCountry: true,
			reason: "confirmed_vpn_outside_country",
			errorCode: "VPN_CONFIRMED_OUTSIDE_COUNTRY",
		}
	}

	if (confirmedAnonymiser && gpsUnavailable) {
		return {
			decision: "block",
			reputationFlagged: true,
			confirmedAnonymiser: true,
			locationMismatch,
			ipCountryMismatch,
			gpsOutsideRequiredCountry: false,
			reason: "confirmed_vpn_gps_unavailable",
			errorCode: "VPN_CONFIRMED_GPS_UNAVAILABLE",
		}
	}

	if (gpsInsideRequiredCountry && (reputationFlagged || ipCountryMismatch)) {
		return {
			decision: "warn",
			reputationFlagged: reputationFlagged || ipCountryMismatch,
			confirmedAnonymiser,
			locationMismatch,
			ipCountryMismatch,
			gpsOutsideRequiredCountry: false,
			reason: gpsFirstWarnReason({
				confirmedAnonymiser,
				ipCountryMismatch,
				ipApiProxy: Boolean(ipApi?.checked && ipApi.isProxy),
			}),
			errorCode: null,
		}
	}

	if (!gpsInsideRequiredCountry) {
		return {
			...emptyDecision(
				"allow",
				gpsOutsideRequiredCountry ? "gps_outside_required_country" : "gps_unavailable"
			),
			locationMismatch,
			ipCountryMismatch,
			gpsOutsideRequiredCountry,
		}
	}

	return {
		...emptyDecision("allow", "clean"),
		ipCountryMismatch,
		gpsOutsideRequiredCountry: false,
	}
}
