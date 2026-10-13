import type { CheckVpnResult, VerifyLocationResult } from "@repo/contracts"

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
 * Geolocation may start when VPN is not positively detected.
 * Inconclusive checks (checked: false) proceed — blocking only on confirmed VPN.
 */
export function isQuickVpnCheckPassed(result: CheckVpnResult | null): boolean {
	if (result === null) return false
	if (result.checked && result.isVpn) return false
	return true
}

/** Show the turn-off-VPN dialog only on confirmed detection. */
export function shouldTreatAsVpnBlock(result: VerifyLocationResult): boolean {
	if (result.reason === "vpn_detected") return true
	if (result.vpnDetails) return true
	if (result.ipApiDetails?.isProxy === true) return true
	return false
}

/**
 * WebRTC can expose a different public IP on normal PH networks (CGNAT, carrier routing,
 * browser privacy). Treat that as a warning unless the backend also saw VPN/proxy evidence
 * or an IP-vs-GPS country mismatch.
 */
export function shouldBlockOnWebrtcMismatch(result: VerifyLocationResult | null): boolean {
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

export function getVpnBlockReasonCopy({
	result,
	ipInfo,
}: VpnBlockReasonInput): VpnBlockReasonCopy {
	if (ipInfo?.org === "WebRTC mismatch") {
		return {
			title: "Your browser and network IP do not match",
			description:
				"Your browser reported a different public IP from the one the meeting server verified. This can happen when a VPN, proxy, browser privacy setting, or network security tool is routing only part of your traffic.",
		}
	}

	if (result?.debugInfo?.errorCode === "VPN_IP_PATH_MISMATCH") {
		return {
			title: "Your network is using different public IP paths",
			description:
				"The IP seen by your browser does not match the IP seen by the meeting server. This often points to a VPN, proxy, secure gateway, or router-level privacy service on the WiFi network.",
		}
	}

	if (result?.debugInfo?.errorCode === "VPN_COUNTRY_MISMATCH") {
		const gpsCountry = result.details?.countryCode
		const networkCountry =
			result.ipApiDetails?.countryCode ?? result.vpnDetails?.country ?? ipInfo?.country
		const countryText =
			networkCountry && gpsCountry
				? ` The network appears to be in ${networkCountry}, but your GPS is in ${gpsCountry}.`
				: ""

		return {
			title: "Your network location does not match your GPS",
			description: `Your GPS and internet connection are pointing to different countries.${countryText} This usually happens with a VPN, proxy, or routed WiFi network.`,
		}
	}

	if (result?.vpnDetails?.proxy === "yes") {
		return {
			title: "This network is listed as a VPN or proxy",
			description:
				"Our network check identified your current public IP as a VPN/proxy connection. Disconnect the VPN or switch to a different network, then try again.",
		}
	}

	if (result?.ipApiDetails?.isProxy === true) {
		return {
			title: "This network IP is flagged as a proxy",
			description:
				"Your current WiFi or internet provider IP is being reported as a proxy/VPN-type connection. This can happen on shared WiFi, office networks, or networks with privacy/security routing.",
		}
	}

	if (result?.ipApiDetails?.checked === true || result?.vpnDetails) {
		return {
			title: "This network looks like a masked connection",
			description:
				"Our location check could not trust this network because it has VPN/proxy-like signals. Try turning off any VPN/proxy tools or use another network.",
		}
	}

	if (ipInfo?.isp || ipInfo?.org) {
		return {
			title: "This network was flagged during the VPN check",
			description:
				"The quick network check flagged this connection before GPS verification. This can be caused by VPN software, browser proxy extensions, or WiFi that routes traffic through a proxy.",
		}
	}

	return {
		title: "We could not verify this network",
		description:
			"The connection looks like it may be masking your real location. Turn off VPN or proxy tools, then try again.",
	}
}
