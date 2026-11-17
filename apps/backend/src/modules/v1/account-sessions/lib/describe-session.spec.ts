import { describeUserAgent, maskIp } from "./describe-session"

describe("describeUserAgent (T-008 §4A.3)", () => {
	it.each([
		[
			"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
			"Chrome on Windows",
			"desktop",
		],
		[
			"Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
			"Safari on iPhone",
			"mobile",
		],
		[
			"Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0",
			"Edge on macOS",
			"desktop",
		],
		[
			"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
			"Chrome on Android",
			"mobile",
		],
	])("%s", (ua, device, kind) => {
		expect(describeUserAgent(ua)).toEqual({ device, kind })
	})

	it("falls back to Unknown device", () => {
		expect(describeUserAgent(null)).toEqual({ device: "Unknown device", kind: "unknown" })
		expect(describeUserAgent("curl/8.0")).toEqual({ device: "Unknown device", kind: "unknown" })
	})
})

describe("maskIp", () => {
	it("keeps the first two IPv4 octets", () => {
		expect(maskIp("203.177.12.34")).toBe("203.177.x.x")
		expect(maskIp("::ffff:10.1.2.3")).toBe("10.1.x.x")
	})
	it("keeps two IPv6 groups", () => {
		expect(maskIp("2001:db8:85a3::8a2e:370:7334")).toBe("2001:db8::x")
	})
	it("returns empty for missing or odd values", () => {
		expect(maskIp(null)).toBe("")
		expect(maskIp("unknown")).toBe("")
	})
})
