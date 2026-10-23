import type { IpApiCheckResult } from "./ip-api-client"
import type { VpnCheckResult } from "./proxycheck-client"
import { isVpnOrProxyActive, resolveIpCountryCode } from "./vpn-detection"

const ipApiBase: IpApiCheckResult = {
	checked: true,
	isProxy: false,
	isHosting: false,
	countryCode: "UA",
	isp: "Example ISP",
	org: "Example Org",
	transportMode: "insecure_http",
	authoritative: false,
}

const proxycheckUnavailable: VpnCheckResult = {
	checked: false,
	isVpn: false,
	ipData: null,
}

const proxycheckClean: VpnCheckResult = {
	checked: true,
	isVpn: false,
	ipData: null,
}

describe("isVpnOrProxyActive", () => {
	it("detects ip-api proxy flag", () => {
		expect(isVpnOrProxyActive({ ...ipApiBase, isProxy: true }, proxycheckUnavailable)).toBe(true)
	})

	it("detects a confirmed proxycheck VPN exit", () => {
		expect(
			isVpnOrProxyActive(ipApiBase, {
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "VPN" },
			})
		).toBe(true)
	})

	it("blocks a TOR exit named by proxycheck", () => {
		expect(
			isVpnOrProxyActive(ipApiBase, {
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "TOR" },
			})
		).toBe(true)
	})

	// Regression, from live data: a plain Globe Telecom fixed line (AS4775) returns
	// `proxy: yes, type: SOCKS5` from proxycheck while
	// ip-api scores it completely clean. proxycheck reports the abuse it saw on the
	// shared address, not this subscriber's connection.
	it("does not block a poisoned consumer address that only proxycheck flags", () => {
		const cleanGlobeLine: IpApiCheckResult = {
			...ipApiBase,
			checked: true,
			isProxy: false,
			isHosting: false,
			countryCode: "PH",
			isp: "Globe Telecom",
		}

		expect(
			isVpnOrProxyActive(cleanGlobeLine, {
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "SOCKS5", provider: "Globe Telecom (GMCR,INC)" },
			})
		).toBe(false)
	})

	it.each(["SOCKS5", "Compromised Server", "Public Proxy", "Web Proxy"])(
		"blocks a %s listing once ip-api corroborates it as infrastructure",
		type => {
			expect(
				isVpnOrProxyActive(
					{ ...ipApiBase, isHosting: true },
					{ checked: true, isVpn: true, ipData: { proxy: "yes", type } }
				)
			).toBe(true)
		}
	)

	it("does not block an untyped listing without corroboration", () => {
		expect(
			isVpnOrProxyActive(ipApiBase, { checked: true, isVpn: true, ipData: { proxy: "yes" } })
		).toBe(false)
	})

	it("trusts proxycheck when it says the address is clean, even if ip-api says hosting", () => {
		expect(
			isVpnOrProxyActive(
				{ ...ipApiBase, isHosting: true },
				{ checked: true, isVpn: false, ipData: { proxy: "no", type: "Business" } }
			)
		).toBe(false)
	})

	it("ignores an unchecked proxycheck result that claims isVpn", () => {
		expect(isVpnOrProxyActive(ipApiBase, { checked: false, isVpn: true, ipData: null })).toBe(false)
	})

	it("ignores an unchecked ip-api result that claims isProxy", () => {
		expect(
			isVpnOrProxyActive({ ...ipApiBase, checked: false, isProxy: true }, proxycheckUnavailable)
		).toBe(false)
	})

	it("does not treat hosting alone as VPN when proxycheck confirms clean", () => {
		expect(isVpnOrProxyActive({ ...ipApiBase, isHosting: true }, proxycheckClean)).toBe(false)
	})

	// Regression: `hosting` used to hard-block whenever proxycheck was unconfigured,
	// which is the staging default. Sampled live, 11 of 16 /20s in Smart Broadband's
	// 175.176.0.0/16 answer `hosting: true, proxy: false` — ordinary PH cellular
	// subscribers with no VPN to turn off.
	it("does not treat hosting alone as VPN when proxycheck is unavailable", () => {
		const smartBroadbandCarrierIp: IpApiCheckResult = {
			...ipApiBase,
			isProxy: false,
			isHosting: true,
			countryCode: "PH",
			isp: "Smart Broadband, Inc.",
			org: "Smart Broadband, Inc",
		}

		expect(isVpnOrProxyActive(smartBroadbandCarrierIp, proxycheckUnavailable)).toBe(false)
	})

	it("stays clean when neither provider could check", () => {
		expect(isVpnOrProxyActive({ ...ipApiBase, checked: false }, proxycheckUnavailable)).toBe(false)
	})
})

describe("resolveIpCountryCode", () => {
	it("uses ip-api country when proxycheck has no country", () => {
		expect(resolveIpCountryCode(ipApiBase, null)).toBe("UA")
	})

	it("prefers the proxycheck ISO code over ip-api", () => {
		expect(resolveIpCountryCode(ipApiBase, { country: "Philippines", isocode: "PH" })).toBe("PH")
	})

	it("uppercases a lowercase ISO code", () => {
		expect(resolveIpCountryCode(null, { isocode: "ph" })).toBe("PH")
	})

	// Regression: proxycheck returns the display name in `country` and the code in
	// `isocode`. Reading `country` yielded "PHILIPPINES", which never equals the
	// reverse-geocoded "PH", so every legitimate PH user tripped VPN_COUNTRY_MISMATCH.
	it("ignores the proxycheck country name and falls back to ip-api", () => {
		const ipApi: IpApiCheckResult = { ...ipApiBase, countryCode: "PH" }
		expect(resolveIpCountryCode(ipApi, { country: "Philippines" })).toBe("PH")
	})

	it("returns null rather than guessing when only a country name is known", () => {
		expect(resolveIpCountryCode(null, { country: "Philippines" })).toBeNull()
	})

	it("ignores an ip-api country code from an unchecked result", () => {
		expect(resolveIpCountryCode({ ...ipApiBase, checked: false }, null)).toBeNull()
	})

	it("rejects a non-alpha-2 isocode", () => {
		expect(resolveIpCountryCode(null, { isocode: "PHL" })).toBeNull()
	})

	it("returns null when nothing is known", () => {
		expect(resolveIpCountryCode(null, null)).toBeNull()
	})
})
