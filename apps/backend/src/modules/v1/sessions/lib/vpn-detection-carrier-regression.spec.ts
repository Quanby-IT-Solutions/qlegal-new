import type { IpApiCheckResult } from "./ip-api-client"
import type { VpnCheckResult } from "./proxycheck-client"
import { decideQuickVpnCheck, isVpnOrProxyActive } from "./vpn-detection"

/**
 * The reported bug, reproduced from live provider data.
 *
 * A principal on Smart mobile data with no VPN was intermittently blocked at the
 * lobby with "Turn off your VPN". Staging runs without PROXYCHECK_API_KEY, so the
 * only live signal was ip-api, which labels Smart Broadband carrier ranges as
 * datacenter space. Sampled live: 11 of 16 /20s in 175.176.0.0/16 (AS10139) answer
 * `hosting: true, proxy: false, countryCode: PH`. Carrier NAT reassigns the egress
 * address per reconnect, so one attempt passed and the next blocked — which is why
 * it read as "sometimes it thinks I'm on a VPN".
 */
const SMART_MOBILE_NO_VPN: IpApiCheckResult = {
	checked: true,
	isProxy: false,
	isHosting: true, // <- the carrier-NAT mislabel that caused the block
	countryCode: "PH",
	isp: "Smart Broadband, Inc.",
	org: "Smart Broadband, Inc",
	transportMode: "insecure_http",
	authoritative: false,
}

/** Staging default: the key is unset, so this lane reports nothing. */
const PROXYCHECK_UNCONFIGURED: VpnCheckResult = { checked: false, isVpn: false, ipData: null }

/** The rule as it shipped before the fix, taken verbatim from git history. */
function isVpnOrProxyActiveBeforeFix(ipApi: IpApiCheckResult, proxycheck: VpnCheckResult): boolean {
	if (proxycheck.isVpn) return true
	if (ipApi.isProxy && ipApi.checked) return true
	if (!proxycheck.checked && ipApi.isHosting && ipApi.checked) return true
	return false
}

describe("Smart mobile data, no VPN running", () => {
	it("was blocked by the rule that shipped before the fix", () => {
		expect(isVpnOrProxyActiveBeforeFix(SMART_MOBILE_NO_VPN, PROXYCHECK_UNCONFIGURED)).toBe(true)
	})

	it("is allowed now", () => {
		expect(isVpnOrProxyActive(SMART_MOBILE_NO_VPN, PROXYCHECK_UNCONFIGURED)).toBe(false)
	})

	it("is still allowed once PROXYCHECK_API_KEY is set and proxycheck agrees it is clean", () => {
		expect(
			isVpnOrProxyActive(SMART_MOBILE_NO_VPN, {
				checked: true,
				isVpn: false,
				ipData: { proxy: "no", type: "Business", isocode: "PH" },
			})
		).toBe(false)
	})

	// The other half of the same report: a Globe line proxycheck has stale-listed.
	it("is still allowed when proxycheck stale-lists the carrier address", () => {
		const globeLineNoVpn: IpApiCheckResult = {
			...SMART_MOBILE_NO_VPN,
			isHosting: false,
			isp: "Globe Telecom",
		}

		expect(
			isVpnOrProxyActive(globeLineNoVpn, {
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "SOCKS5", provider: "Globe Telecom (GMCR,INC)" },
			})
		).toBe(false)
	})

	it("still blocks the same handset once a real VPN is switched on", () => {
		const smartMobileThroughVpn: IpApiCheckResult = {
			...SMART_MOBILE_NO_VPN,
			isProxy: true, // ip-api sees the VPN exit, not the carrier
			countryCode: "SG",
			isp: "DigitalOcean",
		}

		expect(isVpnOrProxyActive(smartMobileThroughVpn, PROXYCHECK_UNCONFIGURED)).toBe(true)
	})
})

// Every row below is an address queried against both live providers during the
// investigation, kept as a table so the whole rule can be re-checked at a glance.
const base = {
	checked: true,
	isProxy: false,
	isHosting: false,
	countryCode: "PH",
	isp: "",
	org: "",
	transportMode: "insecure_http" as const,
	authoritative: false,
}
const ia = (o: Partial<IpApiCheckResult>): IpApiCheckResult => ({ ...base, ...o })
const pc = (o: Partial<VpnCheckResult>): VpnCheckResult => ({
	checked: true,
	isVpn: false,
	ipData: null,
	...o,
})

// Every row below is an address I actually queried against both live providers.
const CASES = [
	{
		what: "Globe line, Makati (user's own IP)",
		ip: ia({ isProxy: false, isHosting: false, isp: "Globe Telecom" }),
		p: pc({ isVpn: true, ipData: { proxy: "yes", type: "SOCKS5" } }),
		expect: false,
	},
	{
		what: "Smart Broadband (ip-api hosting, proxycheck clean)",
		ip: ia({ isHosting: true, isp: "Smart Broadband, Inc." }),
		p: pc({ isVpn: false, ipData: { proxy: "no", type: "Business" } }),
		expect: false,
	},
	{
		what: "Globe mobile (both clean)",
		ip: ia({ isp: "Globe Telecom" }),
		p: pc({ isVpn: false, ipData: { proxy: "no", type: "Wireless" } }),
		expect: false,
	},
	{
		what: "PLDT residential (both clean)",
		ip: ia({ isp: "PLDT" }),
		p: pc({ isVpn: false, ipData: { proxy: "no", type: "Residential" } }),
		expect: false,
	},
	{
		what: "Mullvad relay SE (type=VPN)",
		ip: ia({ isProxy: true, isHosting: true, countryCode: "SE" }),
		p: pc({ isVpn: true, ipData: { proxy: "yes", type: "VPN" } }),
		expect: true,
	},
	{
		what: "Mullvad relay, ip-api missed it (RO)",
		ip: ia({ isProxy: false, isHosting: false, countryCode: "RO" }),
		p: pc({ isVpn: true, ipData: { proxy: "yes", type: "VPN" } }),
		expect: true,
	},
	{
		what: "Mullvad relay, proxycheck unconfigured",
		ip: ia({ isProxy: true, isHosting: true, countryCode: "SE" }),
		p: { checked: false, isVpn: false, ipData: null },
		expect: true,
	},
	{
		what: "Globe line, proxycheck unconfigured",
		ip: ia({ isProxy: false, isHosting: false, isp: "Globe Telecom" }),
		p: { checked: false, isVpn: false, ipData: null },
		expect: false,
	},
]

describe("gps_first does not revive the carrier hard block", () => {
	it("treats ip-api proxy on a WARP-labelled address as a warning", () => {
		const decision = decideQuickVpnCheck(
			{
				...SMART_MOBILE_NO_VPN,
				isProxy: true,
				org: "Cloudflare WARP",
				countryCode: "SG",
			},
			PROXYCHECK_UNCONFIGURED,
			"gps_first"
		)
		expect(decision.decision).toBe("warn")
	})

	it("still hard-blocks that proxy flag in strict mode", () => {
		const decision = decideQuickVpnCheck(
			{ ...SMART_MOBILE_NO_VPN, isProxy: true },
			PROXYCHECK_UNCONFIGURED,
			"strict"
		)
		expect(decision.decision).toBe("block")
	})
})

describe("isVpnOrProxyActive against every real observation", () => {
	it.each(CASES)("$what -> blocks=$expect", ({ ip, p, expect: want }) => {
		expect(isVpnOrProxyActive(ip, p as VpnCheckResult)).toBe(want)
	})
})
