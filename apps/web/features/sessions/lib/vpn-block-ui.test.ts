import { describe, expect, it } from "vitest"

import type { CheckVpnResult, VerifyLocationResult } from "@repo/contracts"

import {
	getVpnBlockReasonCopy,
	isQuickVpnCheckPassed,
	shouldBlockOnWebrtcMismatch,
} from "./vpn-block-ui"

describe("getVpnBlockReasonCopy", () => {
	it("explains IP path mismatches in plain language", () => {
		const result = {
			allowed: false,
			reason: "vpn_detected",
			debugInfo: { errorCode: "VPN_IP_PATH_MISMATCH" },
		} satisfies VerifyLocationResult

		expect(getVpnBlockReasonCopy({ result }).description).toMatch(/does not match/i)
		expect(getVpnBlockReasonCopy({ result }).description).toMatch(/WiFi network/i)
	})

	it("explains a country mismatch without naming either country", () => {
		const result = {
			allowed: false,
			reason: "vpn_detected",
			details: { countryCode: "PH" },
			ipApiDetails: {
				checked: true,
				isProxy: false,
				countryCode: "US",
				isp: "Example ISP",
				org: "Example Org",
			},
			debugInfo: { errorCode: "VPN_COUNTRY_MISMATCH" },
		} satisfies VerifyLocationResult

		const copy = getVpnBlockReasonCopy({ result })

		expect(copy.title).toMatch(/different places/i)
		// Neither country is named, even when the data happens to carry one.
		expect(copy.description).not.toContain("US")
		expect(copy.description).not.toContain("PH")
		expect(copy.description).toMatch(/private relay/i)
	})

	it("explains a browser address mismatch without accusing the user", () => {
		const copy = getVpnBlockReasonCopy({
			ipInfo: { org: "WebRTC mismatch", isp: "198.51.100.10", country: "PH" },
		})

		expect(copy.title).toMatch(/different network address/i)
		expect(copy.description).toMatch(/private relay/i)
	})

	it("uses plain language when a quick check names the network", () => {
		const copy = getVpnBlockReasonCopy({
			ipInfo: { org: "Cloudflare WARP", country: "SG" },
		})

		expect(copy.title).toMatch(/couldn't confirm your location from your network/i)
		expect(copy.description).toMatch(/private relay/i)
		expect(copy.description).not.toMatch(/flagged during the VPN check/i)
	})
})

describe("isQuickVpnCheckPassed", () => {
	it("waits until a result exists", () => {
		expect(isQuickVpnCheckPassed(null)).toBe(false)
	})

	it("continues to GPS on a gps_first warning", () => {
		const result = {
			checked: true,
			isVpn: false,
			decision: "warn",
			reputationFlagged: true,
			gateMode: "gps_first",
			warning:
				"We couldn't confirm your location from your network. We'll check with your device location instead.",
		} satisfies CheckVpnResult

		expect(isQuickVpnCheckPassed(result)).toBe(true)
	})

	it("continues when the check is inconclusive or clean", () => {
		expect(isQuickVpnCheckPassed({ checked: true, isVpn: false, decision: "allow" })).toBe(true)
		expect(isQuickVpnCheckPassed({ checked: true, isVpn: false, decision: "inconclusive" })).toBe(
			true
		)
		expect(isQuickVpnCheckPassed({ checked: false, isVpn: false })).toBe(true)
	})

	it("stops only on a hard block", () => {
		expect(
			isQuickVpnCheckPassed({ checked: true, isVpn: true, decision: "block", gateMode: "strict" })
		).toBe(false)
		expect(isQuickVpnCheckPassed({ checked: true, isVpn: true })).toBe(false)
	})
})

describe("shouldBlockOnWebrtcMismatch", () => {
	it("does not block when backend allowed a clean PH network", () => {
		const result = {
			allowed: true,
			reason: "in_philippines",
			details: { isInPhilippines: true, countryCode: "PH" },
			ipApiDetails: {
				checked: true,
				isProxy: false,
				countryCode: "PH",
				isp: "Globe Telecom",
				org: "Globe Telecom",
			},
		} satisfies VerifyLocationResult

		expect(shouldBlockOnWebrtcMismatch(result)).toBe(false)
	})

	it("blocks when backend country check disagrees with GPS", () => {
		const result = {
			allowed: true,
			reason: "in_philippines",
			details: { isInPhilippines: true, countryCode: "PH" },
			ipApiDetails: {
				checked: true,
				isProxy: false,
				countryCode: "US",
				isp: "Example ISP",
				org: "Example Org",
			},
		} satisfies VerifyLocationResult

		expect(shouldBlockOnWebrtcMismatch(result)).toBe(true)
	})

	it("blocks when backend already has proxy evidence", () => {
		const result = {
			allowed: false,
			reason: "vpn_detected",
			ipApiDetails: {
				checked: true,
				isProxy: true,
				countryCode: "PH",
				isp: "Example ISP",
				org: "Example Org",
			},
		} satisfies VerifyLocationResult

		expect(shouldBlockOnWebrtcMismatch(result)).toBe(true)
	})

	it("explains a confirmed VPN whose GPS fix is outside the Philippines", () => {
		const copy = getVpnBlockReasonCopy({
			result: {
				allowed: false,
				reason: "vpn_detected",
				gateMode: "gps_first",
				details: { countryCode: "SG" },
				debugInfo: { errorCode: "VPN_CONFIRMED_OUTSIDE_COUNTRY" },
			},
		})
		expect(copy.title).toMatch(/outside the Philippines/i)
		expect(copy.description).toContain("SG")
		expect(copy.description).not.toMatch(/don't match/i)
	})

	it("explains a confirmed VPN with no GPS fix", () => {
		const copy = getVpnBlockReasonCopy({
			result: {
				allowed: false,
				reason: "vpn_detected",
				gateMode: "gps_first",
				debugInfo: { errorCode: "VPN_CONFIRMED_GPS_UNAVAILABLE" },
			},
		})
		expect(copy.title).toMatch(/couldn't confirm your device location/i)
		expect(copy.description).toMatch(/denied, timed out, or unavailable/i)
	})

	it("does not hard-block an ICE mismatch in gps_first", () => {
		const result = {
			allowed: true,
			reason: "in_philippines",
			gateMode: "gps_first",
			vpnDecision: "warn",
			details: { isInPhilippines: true, countryCode: "PH" },
			ipApiDetails: {
				checked: true,
				isProxy: true,
				countryCode: "SG",
				isp: "Cloudflare",
				org: "Cloudflare WARP",
			},
		} satisfies VerifyLocationResult

		expect(shouldBlockOnWebrtcMismatch(result)).toBe(false)
		expect(shouldBlockOnWebrtcMismatch(result, "gps_first")).toBe(false)
	})

	it("does not hard-block a GPS-PH user on a foreign proxy exit in gps_first", () => {
		const result = {
			allowed: true,
			reason: "in_philippines",
			gateMode: "gps_first",
			vpnDecision: "warn",
			details: { isInPhilippines: true, countryCode: "PH" },
			ipApiDetails: {
				checked: true,
				isProxy: true,
				countryCode: "SG",
				isp: "Cloudflare",
				org: "Cloudflare WARP",
			},
			vpnDetails: { proxy: "yes", type: "VPN", isocode: "SG", organisation: "Cloudflare WARP" },
		} satisfies VerifyLocationResult

		expect(shouldBlockOnWebrtcMismatch(result)).toBe(false)
	})
})
