import { describe, expect, it } from "vitest"

import {
	isPublicRoutableIpv4,
	parseCandidateIpv4,
} from "@/core/hooks/use-webrtc-leak-detection"

describe("WebRTC leak detection helpers", () => {
	it("extracts only the ICE candidate address", () => {
		const candidate =
			"candidate:842163049 1 udp 1677729535 203.0.114.20 60769 typ srflx raddr 0.0.0.0 rport 0"

		expect(parseCandidateIpv4(candidate)).toBe("203.0.114.20")
	})

	it("ignores private, unspecified, and reserved candidate addresses", () => {
		const candidates = [
			"candidate:1 1 udp 1 192.168.1.10 123 typ host",
			"candidate:1 1 udp 1 10.0.0.10 123 typ host",
			"candidate:1 1 udp 1 0.0.0.0 123 typ srflx",
			"candidate:1 1 udp 1 100.64.1.20 123 typ srflx",
			"candidate:1 1 udp 1 203.0.113.20 123 typ srflx",
		]

		for (const candidate of candidates) {
			expect(parseCandidateIpv4(candidate)).toBeNull()
		}
	})

	it("classifies globally routable IPv4 addresses", () => {
		expect(isPublicRoutableIpv4("8.8.8.8")).toBe(true)
		expect(isPublicRoutableIpv4("1.1.1.1")).toBe(true)
		expect(isPublicRoutableIpv4("999.1.1.1")).toBe(false)
		expect(isPublicRoutableIpv4("01.1.1.1")).toBe(false)
	})
})
