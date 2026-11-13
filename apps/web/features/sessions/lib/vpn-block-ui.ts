import type { CheckVpnResult, VerifyLocationResult, VpnGateMode } from "@repo/contracts"

export const GPS_FIRST_NETWORK_NOTICE =
	"We couldn't confirm your location from your network. We'll check with your device location instead."

interface VpnBlockReasonInput {
	result?: VerifyLocationResult | null
	ipInfo?: {
		isp?: string
		org?: string
		country?: string
	} | null
}

interface VpnBlockReasonCopy {
	title: string
	description: string
}

/**
 * Geolocation may start unless the server asked for a hard block.
 * `gps_first` warnings (`decision: "warn"`) continue to the device location.
 * Inconclusive checks proceed.
 */
export function isQuickVpnCheckPassed(result: CheckVpnResult | null): boolean {
	if (result === null) return false
	if (result.decision === "block") return false
	if (
		result.decision === "warn" ||
		result.decision === "allow" ||
		result.decision === "inconclusive"
	) {
		return true
	}
	if (result.checked && result.isVpn) return false
	return true
}

/**
 * The blocking dialog is only for a server hard block.
 * A reputation flag on an allowed result is a warning and must not reopen it.
 */
export function shouldTreatAsVpnBlock(result: VerifyLocationResult): boolean {
	if (result.vpnDecision === "warn" || result.vpnDecision === "allow") return false
	if (result.allowed) return false
	return result.reason === "vpn_detected"
}

/**
 * WebRTC can expose a different public IP on normal PH networks (CGNAT, carrier routing,
 * browser privacy). Treat that as a warning unless the backend also saw VPN/proxy evidence
 * or an IP-vs-GPS country mismatch.
 */
/**
 * WebRTC ICE vs the server IP.
 *
 * In `gps_first` this never hard-blocks. A different ICE address, an ip-api proxy
 * flag, or an IP country that disagrees with GPS is a warning at most, and the
 * server already decided that. Blocking here would undo that decision.
 *
 * In `strict` (or when the server omits the mode) the previous rule stays:
 * block only when the backend also saw VPN/proxy evidence or a country mismatch.
 */
export function shouldBlockOnWebrtcMismatch(
	result: VerifyLocationResult | null,
	gateMode?: VpnGateMode
): boolean {
	const mode = gateMode ?? result?.gateMode
	if (mode === "gps_first") return false
	if (!result) return false
	if (shouldTreatAsVpnBlock(result)) return true
	if (result.debugInfo?.errorCode === "VPN_IP_PATH_MISMATCH") return true
	if (result.debugInfo?.errorCode === "VPN_COUNTRY_MISMATCH") return true

	const gpsCountry = result.details?.countryCode?.trim().toUpperCase()
	const networkCountry = result.ipApiDetails?.countryCode?.trim().toUpperCase()
	if (gpsCountry && networkCountry && gpsCountry !== networkCountry) return true

	return false
}

export function vpnInfoFromCheckResult(
	result: CheckVpnResult | VerifyLocationResult
): { isp?: string; org?: string; country?: string } | null {
	if ("ipInfo" in result && result.ipInfo) {
		return {
			isp: result.ipInfo.isp,
			org: result.ipInfo.org,
			country: result.ipInfo.country,
		}
	}
	if ("vpnDetails" in result && result.vpnDetails) {
		return {
			isp: result.vpnDetails.provider,
			org: result.vpnDetails.organisation,
			country: result.vpnDetails.country,
		}
	}
	if ("ipApiDetails" in result && result.ipApiDetails) {
		return {
			isp: result.ipApiDetails.isp ?? undefined,
			org: result.ipApiDetails.org ?? undefined,
			country: result.ipApiDetails.countryCode ?? undefined,
		}
	}
	return null
}

export function getVpnBlockReasonCopy({ result, ipInfo }: VpnBlockReasonInput): VpnBlockReasonCopy {
	if (ipInfo?.org === "WebRTC mismatch") {
		return {
			title: "Your browser reported a different network address",
			description:
				"Your browser and the meeting server don't see the same public address. A VPN, private relay, or browser privacy setting can cause that. Turn off the relay, or report this if you aren't using one.",
		}
	}

	if (result?.debugInfo?.errorCode === "VPN_IP_PATH_MISMATCH") {
		return {
			title: "Your browser and the meeting server saw different networks",
			description:
				"The network your browser is using does not match the one the meeting server sees. This can happen with a VPN, private relay, or a privacy feature on the WiFi network. Turn it off, then try again.",
		}
	}

	if (
		result?.debugInfo?.errorCode === "VPN_COUNTRY_MISMATCH" ||
		result?.debugInfo?.errorCode === "VPN_CONFIRMED_OUTSIDE_COUNTRY"
	) {
		const gpsCountry = result.details?.countryCode
		const networkCountry =
			result.ipApiDetails?.countryCode ??
			result.vpnDetails?.isocode ??
			result.vpnDetails?.country ??
			ipInfo?.country
		const countryText =
			networkCountry && gpsCountry
				? ` The network appears to be in ${networkCountry}, and your device location is ${gpsCountry}.`
				: ""

		return {
			title: "Your network and your device are in different places",
			description: `Your device location and your network don't match.${countryText} Turn off any VPN or private relay so they can match, or report this if that doesn't apply.`,
		}
	}

	if (result?.vpnDetails?.proxy === "yes" && isConfirmedVpnType(result.vpnDetails.type)) {
		return {
			title: "This network is listed as a VPN or private relay",
			description:
				"This public address is listed as a VPN or TOR exit, and it doesn't match your device location. Turn off the VPN or private relay, then try again. If you aren't using one, use the report option.",
		}
	}

	if (result?.vpnDetails?.proxy === "yes" || result?.ipApiDetails?.isProxy === true) {
		return {
			title: "We couldn't confirm your location from your network",
			description:
				"Something about this network made the location check uncertain. We'll use your device location when we can. If you were asked to stop here, turn off any VPN or private relay, or report this if you aren't using one.",
		}
	}

	if (ipInfo?.isp || ipInfo?.org) {
		return {
			title: "We couldn't confirm your location from your network",
			description:
				"This connection needs another look before we can continue. Turn off any VPN or private relay (including iCloud Private Relay or Cloudflare WARP), then try again. If you aren't using one, report this.",
		}
	}

	return {
		title: "We couldn't confirm your location from your network",
		description:
			"Turn off any VPN or private relay, then try again. If you aren't using one, use the report option and support will follow up.",
	}
}

function isConfirmedVpnType(type: string | undefined): boolean {
	const normalized = type?.trim().toLowerCase()
	return normalized === "vpn" || normalized === "tor"
}
