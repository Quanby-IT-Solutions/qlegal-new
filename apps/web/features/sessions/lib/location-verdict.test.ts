import { describe, expect, it } from "vitest"

import type { VerifyLocationResult } from "@repo/contracts"

import { classifyVerifyLocationResult } from "./location-verdict"

const on = { vpnDetectionEnabled: true }
const off = { vpnDetectionEnabled: false }

function result(partial: Partial<VerifyLocationResult>): VerifyLocationResult {
	return { allowed: false, reason: "server_error", ...partial } as VerifyLocationResult
}

describe("classifyVerifyLocationResult", () => {
	it("allowed with no client IP, or with the VPN lane off, is simply allowed", () => {
		expect(
			classifyVerifyLocationResult(result({ allowed: true, reason: "in_philippines" }), on)
		).toBe("allowed")
		expect(
			classifyVerifyLocationResult(
				result({ allowed: true, reason: "in_philippines", clientIp: "203.0.113.1" }),
				off
			)
		).toBe("allowed")
	})

	it("allowed with a client IP and the VPN lane on still needs the network cross-check", () => {
		expect(
			classifyVerifyLocationResult(
				result({ allowed: true, reason: "in_philippines", clientIp: "203.0.113.1" }),
				on
			)
		).toBe("allowed_needs_network_cross_check")
	})

	it("treats a VPN verdict as vpn only when the VPN lane is on", () => {
		const vpn = result({ allowed: false, reason: "vpn_detected" })
		expect(classifyVerifyLocationResult(vpn, on)).toBe("vpn")
		expect(classifyVerifyLocationResult(vpn, off)).toBe("error")
	})

	it("maps outside_philippines on its own", () => {
		expect(
			classifyVerifyLocationResult(result({ allowed: false, reason: "outside_philippines" }), on)
		).toBe("outside_philippines")
	})

	it.each([
		"server_error",
		"google_maps_api_error",
		"location_unknown",
		"geolocation_error",
	] as const)("maps %s to error", reason => {
		expect(classifyVerifyLocationResult(result({ allowed: false, reason }), on)).toBe("error")
	})
})
