import type { IpApiCheckResult } from "./ip-api-client"
import type { VpnCheckResult } from "./proxycheck-client"
import {
	decideGpsFirstVerify,
	decideQuickVpnCheck,
	isConfirmedAnonymiserService,
	isVpnOrProxyActive,
	resolveIpCountryCode,
} from "./vpn-detection"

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

const phIpApi: IpApiCheckResult = {
	...ipApiBase,
	countryCode: "PH",
	isp: "Smart Broadband, Inc.",
	org: "Smart Broadband, Inc",
}

describe("gps_first quick check never hard-blocks", () => {
	it("warns on ip-api proxy alone", () => {
		const decision = decideQuickVpnCheck(
			{ ...phIpApi, isProxy: true, org: "Cloudflare WARP", countryCode: "SG" },
			proxycheckUnavailable,
			"gps_first"
		)
		expect(decision.decision).toBe("warn")
		expect(decision.reputationFlagged).toBe(true)
		expect(decision.confirmedAnonymiser).toBe(false)
	})

	it("warns on a confirmed VPN type instead of blocking", () => {
		const decision = decideQuickVpnCheck(
			phIpApi,
			{ checked: true, isVpn: true, ipData: { proxy: "yes", type: "VPN" } },
			"gps_first"
		)
		expect(decision.decision).toBe("warn")
		expect(decision.confirmedAnonymiser).toBe(true)
	})

	it("keeps strict blocking on the same signals", () => {
		expect(
			decideQuickVpnCheck({ ...phIpApi, isProxy: true }, proxycheckUnavailable, "strict").decision
		).toBe("block")
		expect(
			decideQuickVpnCheck(
				phIpApi,
				{ checked: true, isVpn: true, ipData: { proxy: "yes", type: "TOR" } },
				"strict"
			).decision
		).toBe("block")
	})
})

describe("decideGpsFirstVerify", () => {
	const warpSgWireless = {
		checked: true,
		isVpn: true,
		ipData: {
			proxy: "yes" as const,
			type: "Wireless",
			organisation: "Cloudflare WARP",
			country: "Singapore",
			isocode: "SG",
			asn: "AS13335",
		},
	}
	const warpTypedVpnSg = {
		checked: true,
		isVpn: true,
		ipData: {
			proxy: "yes" as const,
			type: "VPN",
			organisation: "Cloudflare WARP",
			country: "Singapore",
			isocode: "SG",
			asn: "AS13335",
		},
	}

	it("allows a WARP-typed VPN with an SG exit when GPS is in PH, and warns", () => {
		const decision = decideGpsFirstVerify({
			ipApi: { ...phIpApi, isProxy: true, countryCode: "SG", org: "Cloudflare WARP" },
			proxycheck: warpTypedVpnSg,
			gpsCountry: "PH",
			requireCountry: "PH",
		})
		expect(isConfirmedAnonymiserService(warpTypedVpnSg)).toBe(true)
		expect(decision.decision).toBe("warn")
		expect(decision.reason).toBe("confirmed_vpn_gps_ph")
		expect(decision.locationMismatch).toBe(false)
		expect(decision.ipCountryMismatch).toBe(true)
		expect(decision.errorCode).toBeNull()
	})

	it("warns on an iCloud Private Relay foreign exit when GPS is in PH", () => {
		const decision = decideGpsFirstVerify({
			ipApi: { ...phIpApi, isProxy: true, countryCode: "SG", org: "iCloud Private Relay" },
			proxycheck: {
				checked: true,
				isVpn: true,
				ipData: {
					proxy: "yes",
					type: "VPN",
					organisation: "iCloud Private Relay",
					country: "Singapore",
					isocode: "SG",
				},
			},
			gpsCountry: "PH",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("warn")
		expect(decision.reason).toBe("confirmed_vpn_gps_ph")
	})

	it("warns when WARP is not typed VPN but the exit country is not PH", () => {
		const decision = decideGpsFirstVerify({
			ipApi: { ...phIpApi, isProxy: true, countryCode: "SG", org: "Cloudflare WARP" },
			proxycheck: warpSgWireless,
			gpsCountry: "PH",
			requireCountry: "PH",
		})
		expect(isConfirmedAnonymiserService(warpSgWireless)).toBe(false)
		expect(decision.decision).toBe("warn")
		expect(decision.reason).toBe("ip_country_mismatch_gps_ph")
		expect(decision.locationMismatch).toBe(false)
	})

	it("warns on a confirmed VPN whose exit is also in PH", () => {
		const decision = decideGpsFirstVerify({
			ipApi: phIpApi,
			proxycheck: {
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "VPN", isocode: "PH", country: "Philippines" },
			},
			gpsCountry: "PH",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("warn")
		expect(decision.reason).toBe("confirmed_vpn_gps_ph")
	})

	it("warns on ip-api proxy alone when GPS matches", () => {
		const decision = decideGpsFirstVerify({
			ipApi: { ...phIpApi, isProxy: true },
			proxycheck: proxycheckUnavailable,
			gpsCountry: "PH",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("warn")
		expect(decision.confirmedAnonymiser).toBe(false)
		expect(decision.reason).toBe("ip_api_proxy_gps_ph")
	})

	it("warns on a country mismatch that has no confirmed VPN", () => {
		const decision = decideGpsFirstVerify({
			ipApi: { ...phIpApi, countryCode: "US", isProxy: false },
			proxycheck: { checked: true, isVpn: false, ipData: { proxy: "no", isocode: "US" } },
			gpsCountry: "PH",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("warn")
		expect(decision.reason).toBe("ip_country_mismatch_gps_ph")
		expect(decision.locationMismatch).toBe(false)
	})

	it("allows a clean IP when GPS is in PH", () => {
		const decision = decideGpsFirstVerify({
			ipApi: phIpApi,
			proxycheck: { checked: true, isVpn: false, ipData: { proxy: "no", isocode: "PH" } },
			gpsCountry: "PH",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("allow")
		expect(decision.reason).toBe("clean")
		expect(decision.reputationFlagged).toBe(false)
	})

	it("blocks a confirmed VPN when GPS is outside the required country", () => {
		const decision = decideGpsFirstVerify({
			ipApi: { ...phIpApi, countryCode: "SG" },
			proxycheck: {
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "TOR", isocode: "SG" },
			},
			gpsCountry: "SG",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("block")
		expect(decision.reason).toBe("confirmed_vpn_outside_country")
		expect(decision.errorCode).toBe("VPN_CONFIRMED_OUTSIDE_COUNTRY")
	})

	it("blocks a confirmed VPN outside PH even when the IP country also disagrees", () => {
		const decision = decideGpsFirstVerify({
			ipApi: { ...phIpApi, countryCode: "US" },
			proxycheck: {
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "VPN", isocode: "US" },
			},
			gpsCountry: "SG",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("block")
		expect(decision.errorCode).toBe("VPN_CONFIRMED_OUTSIDE_COUNTRY")
		expect(decision.ipCountryMismatch).toBe(true)
	})

	it.each(["denied", "timeout", "unavailable", "failed"] as const)(
		"blocks a confirmed VPN when GPS is %s",
		gpsAvailability => {
			const decision = decideGpsFirstVerify({
				ipApi: { ...phIpApi, countryCode: "SG" },
				proxycheck: {
					checked: true,
					isVpn: true,
					ipData: { proxy: "yes", type: "VPN", isocode: "SG" },
				},
				gpsCountry: null,
				gpsAvailability,
				requireCountry: "PH",
			})
			expect(decision.decision).toBe("block")
			expect(decision.reason).toBe("confirmed_vpn_gps_unavailable")
			expect(decision.errorCode).toBe("VPN_CONFIRMED_GPS_UNAVAILABLE")
			expect(decision.locationMismatch).toBe(true)
		}
	)

	it("blocks a confirmed VPN when a denial is reported with a stale PH country", () => {
		const decision = decideGpsFirstVerify({
			ipApi: phIpApi,
			proxycheck: {
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "VPN", isocode: "PH" },
			},
			gpsCountry: "PH",
			gpsAvailability: "denied",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("block")
		expect(decision.errorCode).toBe("VPN_CONFIRMED_GPS_UNAVAILABLE")
	})

	it("does not VPN-block a GPS denial that is not a confirmed VPN", () => {
		const decision = decideGpsFirstVerify({
			ipApi: { ...phIpApi, isProxy: true, countryCode: "SG" },
			proxycheck: proxycheckUnavailable,
			gpsCountry: null,
			gpsAvailability: "denied",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("allow")
		expect(decision.reason).toBe("gps_unavailable")
		expect(decision.errorCode).toBeNull()
	})

	it("leaves GPS outside PH to the PH-only check when the IP is not a confirmed VPN", () => {
		const decision = decideGpsFirstVerify({
			ipApi: { ...phIpApi, countryCode: "SG" },
			proxycheck: { checked: true, isVpn: false, ipData: { proxy: "no", isocode: "SG" } },
			gpsCountry: "SG",
			requireCountry: "PH",
		})
		expect(decision.decision).toBe("allow")
		expect(decision.reason).toBe("gps_outside_required_country")
		expect(decision.gpsOutsideRequiredCountry).toBe(true)
	})
})
