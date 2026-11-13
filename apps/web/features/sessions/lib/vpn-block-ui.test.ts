import { describe, expect, it } from "vitest"

import type { VerifyLocationResult } from "@repo/contracts"

import { getVpnBlockReasonCopy, shouldBlockOnWebrtcMismatch } from "./vpn-block-ui"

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

		expect(copy.title).toMatch(/network location/i)
		// Neither country is named, even when the data happens to carry one.
		expect(copy.description).not.toContain("US")
		expect(copy.description).not.toContain("PH")
		expect(copy.description).toMatch(/different countries/i)
	})

	it("explains WebRTC mismatches as partial traffic routing", () => {
		const copy = getVpnBlockReasonCopy({
			ipInfo: { org: "WebRTC mismatch", isp: "198.51.100.10", country: "PH" },
		})

		expect(copy.title).toMatch(/browser and network IP/i)
		expect(copy.description).toMatch(/routing only part of your traffic/i)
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
})
