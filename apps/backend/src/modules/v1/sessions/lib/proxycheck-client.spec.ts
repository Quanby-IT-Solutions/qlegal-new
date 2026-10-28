import { checkVpnStatus, clearVpnStatusCache } from "./proxycheck-client"

jest.mock("@/config/env.config", () => ({
	env: { PROXYCHECK_API_KEY: "test-key", NODE_ENV: "test" },
}))

const IP = "175.176.30.40"

function mockProxycheck(payload: Record<string, unknown>) {
	global.fetch = jest.fn().mockResolvedValue({
		ok: true,
		json: async () => ({ status: "ok", [IP]: payload }),
	}) as unknown as typeof fetch
}

describe("checkVpnStatus", () => {
	const originalFetch = global.fetch

	beforeEach(() => {
		clearVpnStatusCache()
	})

	afterEach(() => {
		global.fetch = originalFetch
		jest.clearAllMocks()
	})

	it("requests asn=1 so isocode and type are populated, with the key as a header", async () => {
		mockProxycheck({ proxy: "no", type: "Wireless", country: "Philippines", isocode: "PH" })

		await checkVpnStatus(IP)

		const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
		expect(url).toBe(`https://proxycheck.io/v2/${IP}?vpn=1&asn=1`)
		expect(url).not.toContain("key=")
		expect(init.headers.Key).toBe("test-key")
	})

	it("reports a confirmed VPN exit", async () => {
		mockProxycheck({ proxy: "yes", type: "VPN", isocode: "US" })

		const result = await checkVpnStatus(IP)

		expect(result).toMatchObject({ checked: true, isVpn: true })
	})

	it("blocks a public proxy listing", async () => {
		mockProxycheck({ proxy: "yes", type: "Public Proxy", isocode: "PH" })

		expect(await checkVpnStatus(IP)).toMatchObject({ checked: true, isVpn: true })
	})

	// The client reports the raw listing and preserves `type`; deciding whether that
	// listing is strong enough to block belongs to `isVpnOrProxyActive`.
	it("reports the raw listing and preserves the type for the decision layer", async () => {
		mockProxycheck({ proxy: "yes", type: "SOCKS5", provider: "Globe Telecom", isocode: "PH" })

		const result = await checkVpnStatus(IP)

		expect(result).toMatchObject({ checked: true, isVpn: true })
		expect(result.ipData?.type).toBe("SOCKS5")
	})

	it("passes the isocode through for the country comparison", async () => {
		mockProxycheck({ proxy: "no", type: "Wireless", country: "Philippines", isocode: "PH" })

		const result = await checkVpnStatus(IP)

		expect(result.ipData?.isocode).toBe("PH")
		expect(result.ipData?.country).toBe("Philippines")
	})

	// Observed live: this is what an unkeyed (or distrusted-egress) query returns.
	it("fails open with a credential hint when the provider denies the query", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				status: "denied",
				message: "Your access to the API has been blocked due to using a proxy server",
			}),
		}) as unknown as typeof fetch

		const result = await checkVpnStatus(IP)

		expect(result).toMatchObject({ checked: false, isVpn: false, ipData: null })
		expect(result.message).toContain("PROXYCHECK_API_KEY")
	})

	it("fails open and stays uncached on a provider error", async () => {
		global.fetch = jest
			.fn()
			.mockResolvedValue({ ok: false, status: 429 }) as unknown as typeof fetch

		expect(await checkVpnStatus(IP)).toMatchObject({ checked: false, isVpn: false })

		// A rate-limited lookup must not pin the weakened verdict for the whole TTL.
		mockProxycheck({ proxy: "yes", type: "VPN" })
		expect(await checkVpnStatus(IP)).toMatchObject({ checked: true, isVpn: true })
	})

	it("serves a repeat lookup for the same IP from cache", async () => {
		mockProxycheck({ proxy: "no", type: "Wireless", isocode: "PH" })

		await checkVpnStatus(IP)
		await checkVpnStatus(IP)

		expect(global.fetch).toHaveBeenCalledTimes(1)
	})

	it("coalesces concurrent lookups for the same IP", async () => {
		mockProxycheck({ proxy: "no", type: "Wireless", isocode: "PH" })

		await Promise.all([checkVpnStatus(IP), checkVpnStatus(IP), checkVpnStatus(IP)])

		expect(global.fetch).toHaveBeenCalledTimes(1)
	})
})
