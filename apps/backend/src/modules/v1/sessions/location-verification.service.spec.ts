import { Logger } from "@nestjs/common"
import type { Request } from "express"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"

import { getCountryFromCoordinates } from "./lib/google-maps-geocode"
import { checkIpApi, type IpApiCheckResult } from "./lib/ip-api-client"
import { checkVpnStatus, type VpnCheckResult } from "./lib/proxycheck-client"
import {
	getRecentAllowedLocationAudit,
	LocationVerificationService,
} from "./location-verification.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn() },
}))
jest.mock("./lib/google-maps-geocode", () => ({ getCountryFromCoordinates: jest.fn() }))
jest.mock("./lib/ip-api-client", () => ({ checkIpApi: jest.fn() }))
jest.mock("./lib/proxycheck-client", () => ({ checkVpnStatus: jest.fn() }))
jest.mock("@/config/env.config", () => ({
	env: {
		SESSION_GPS_MAX_ACCURACY_M: 200,
		SESSION_REQUIRE_COUNTRY: "PH",
		SESSION_VPN_DETECTION_ENABLED: "true",
		SESSION_LOCATION_TOKEN_TTL_MIN: 5,
		NODE_ENV: "test",
	},
}))

const APPOINTMENT_ID = "11111111-1111-1111-1111-111111111111"
const USER_ID = "enp-user-1"

const ctx: QlegalSessionContext = {
	userId: USER_ID,
	role: "enp",
	subOrgIds: ["sub-1"],
} as unknown as QlegalSessionContext

/** A handset on Smart mobile data in Manila: carrier NAT address, no VPN. */
const MANILA = { latitude: 14.5547, longitude: 120.9947, accuracyMeters: 25 }
const CARRIER_IP = "175.176.30.40"

function ipApi(overrides: Partial<IpApiCheckResult> = {}): IpApiCheckResult {
	return {
		checked: true,
		isProxy: false,
		isHosting: false,
		countryCode: "PH",
		isp: "Smart Broadband, Inc.",
		org: "Smart Broadband, Inc",
		transportMode: "insecure_http",
		authoritative: false,
		...overrides,
	}
}

function proxycheck(overrides: Partial<VpnCheckResult> = {}): VpnCheckResult {
	return { checked: false, isVpn: false, ipData: null, ...overrides }
}

function request(): Request {
	return {
		headers: { "x-real-ip": CARRIER_IP },
		socket: { remoteAddress: CARRIER_IP },
		ip: CARRIER_IP,
	} as unknown as Request
}

describe("LocationVerificationService.verifyLocation", () => {
	let service: LocationVerificationService
	let auditValues: jest.Mock

	beforeEach(() => {
		jest.clearAllMocks()
		;(env as { SESSION_VPN_GATE_MODE: string }).SESSION_VPN_GATE_MODE = "gps_first"
		service = new LocationVerificationService()

		// assertAppointmentAccess: the caller is the appointment's ENP.
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [
						{
							enpUserId: USER_ID,
							clientUserId: "client-1",
							kind: "ren",
							appointmentPurpose: "notarization",
						},
					],
				}),
			}),
		})

		auditValues = jest.fn().mockResolvedValue(undefined)
		;(db.insert as jest.Mock).mockReturnValue({ values: auditValues })
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "PH",
			formattedAddress: "Manila, Metro Manila, Philippines",
			parsedAddress: null,
		})
	})

	function auditPayload(): Record<string, unknown> {
		return (auditValues.mock.calls[0]![0] as { payload: Record<string, unknown> }).payload
	}

	// The reported bug: ip-api labels carrier NAT pools as datacenter ranges, and
	// with PROXYCHECK_API_KEY unset that was the sole hard blocker.
	it("allows a PH carrier IP that ip-api labels hosting when proxycheck is unconfigured", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ isHosting: true }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
		expect(result.reason).toBe("in_philippines")
	})

	// proxycheck returns the display name in `country`; only `isocode` is comparable.
	it("does not report a country mismatch from the proxycheck country name", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({
				checked: true,
				ipData: {
					proxy: "no",
					type: "Wireless",
					country: "Philippines",
					isocode: "PH",
					provider: "Smart Broadband",
				},
			})
		)

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
		expect(result.reason).toBe("in_philippines")
	})

	it("allows when proxycheck reports only a country name and no isocode", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({ checked: true, ipData: { proxy: "no", country: "Philippines" } })
		)

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
	})

	it("allows a confirmed VPN exit when GPS and the network are both in PH", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "VPN", isocode: "PH" },
			})
		)

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
		expect(result.reason).toBe("in_philippines")
		expect(result.vpnDecision).toBe("warn")
		expect(auditPayload().decision).toBe("warn")
		expect(auditPayload().vpnReason).toBe("confirmed_vpn_gps_ph")
		expect(auditPayload().gateMode).toBe("gps_first")
	})

	it("skips VPN lanes for consultation and allows PH GPS", async () => {
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [
						{
							enpUserId: USER_ID,
							clientUserId: "client-1",
							kind: "ren",
							appointmentPurpose: "consultation",
						},
					],
				}),
			}),
		})
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ isProxy: true }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({ checked: true, isVpn: true, ipData: { proxy: "yes", type: "VPN" } })
		)

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
		expect(result.reason).toBe("in_philippines")
		expect(checkIpApi).not.toHaveBeenCalled()
		expect(checkVpnStatus).not.toHaveBeenCalled()
	})

	it("allows an ip-api proxy flag when GPS is in PH and records a warning", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(
			ipApi({ isProxy: true, org: "Cloudflare WARP", countryCode: "SG" })
		)
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({
				checked: true,
				isVpn: true,
				ipData: {
					proxy: "yes",
					type: "Wireless",
					organisation: "Cloudflare WARP",
					country: "Singapore",
					isocode: "SG",
					asn: "AS13335",
				},
			})
		)

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
		expect(result.vpnDecision).toBe("warn")
		expect(result.vpnWarning).toMatch(/device location/i)
		const payload = auditPayload()
		expect(payload.decision).toBe("warn")
		expect(payload.vpnReason).toBe("ip_country_mismatch_gps_ph")
		expect(payload.providerSummary).toMatchObject({
			proxycheck: { organisation: "Cloudflare WARP", type: "Wireless", country: "Singapore" },
			ipApi: { proxy: true, countryCode: "SG" },
		})
	})

	it("warns on an IP-vs-GPS country mismatch that is not a confirmed VPN", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ countryCode: "US" }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
		expect(result.reason).toBe("in_philippines")
		expect(result.vpnDecision).toBe("warn")
		expect(auditPayload().decision).toBe("warn")
		expect(auditPayload().vpnReason).toBe("ip_country_mismatch_gps_ph")
		expect(auditPayload().errorCode).toBeNull()
	})

	it("allows a WARP-typed VPN with an SG exit when GPS is in PH and logs a warning", async () => {
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		;(checkIpApi as jest.Mock).mockResolvedValue(
			ipApi({ isProxy: true, countryCode: "SG", org: "Cloudflare WARP" })
		)
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({
				checked: true,
				isVpn: true,
				ipData: {
					proxy: "yes",
					type: "VPN",
					organisation: "Cloudflare WARP",
					isocode: "SG",
					country: "Singapore",
				},
			})
		)

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
		expect(result.reason).toBe("in_philippines")
		expect(result.vpnDecision).toBe("warn")
		expect(auditPayload().decision).toBe("warn")
		expect(auditPayload().vpnReason).toBe("confirmed_vpn_gps_ph")
		expect(auditPayload().stage).toBe("verify_location")
		const lines = warn.mock.calls.map(call => String(call[0]))
		expect(lines.some(line => line.includes("VPN_DETECTED action=warning"))).toBe(true)
		expect(lines.some(line => line.includes("reason=confirmed_vpn_gps_ph"))).toBe(true)
		warn.mockRestore()
	})

	it("blocks a confirmed VPN when GPS is outside the Philippines", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ countryCode: "SG" }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({
				checked: true,
				isVpn: true,
				ipData: { proxy: "yes", type: "VPN", isocode: "SG", country: "Singapore" },
			})
		)
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "SG",
			formattedAddress: "Singapore",
			parsedAddress: null,
		})

		const result = await service.verifyLocation(ctx, request(), {
			latitude: 1.3521,
			longitude: 103.8198,
			accuracyMeters: 20,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(false)
		expect(result.reason).toBe("vpn_detected")
		expect(result.debugInfo?.errorCode).toBe("VPN_CONFIRMED_OUTSIDE_COUNTRY")
		expect(auditPayload().decision).toBe("block")
		expect(auditPayload().vpnReason).toBe("confirmed_vpn_outside_country")
	})

	it("proceeds when neither reputation provider could check the address", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ checked: false, countryCode: null }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
	})

	it("denies a GPS fix outside the required country", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ countryCode: "SG" }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "SG",
			formattedAddress: "Singapore",
			parsedAddress: null,
		})

		const result = await service.verifyLocation(ctx, request(), {
			latitude: 1.3521,
			longitude: 103.8198,
			accuracyMeters: 20,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(false)
		expect(result.reason).toBe("outside_philippines")
	})

	it("allows a low-accuracy GPS fix when reverse geocoding confirms the Philippines", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			accuracyMeters: 950,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
		expect(result.reason).toBe("in_philippines")
		expect(checkIpApi).toHaveBeenCalled()
		expect(checkVpnStatus).toHaveBeenCalled()
	})

	it("persists the hosting signal for diagnosis even though it never blocks", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ isHosting: true }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		await service.verifyLocation(ctx, request(), { ...MANILA, appointmentId: APPOINTMENT_ID })

		const ipApiDetails = auditPayload().ipApiDetails as IpApiCheckResult
		expect(ipApiDetails.isHosting).toBe(true)
	})

	it("writes an audit row for a clean, a flagged, and an inconclusive quick check", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({ checked: true, ipData: { proxy: "no", isocode: "PH" } })
		)
		const clean = await service.checkVpn(ctx, request(), { appointmentId: APPOINTMENT_ID })
		expect(clean.isVpn).toBe(false)
		expect(clean.decision).toBe("allow")
		expect(auditPayload().stage).toBe("check_vpn")
		expect(auditPayload().decision).toBe("allow")
		expect(auditPayload().allowed).toBe(false)

		auditValues.mockClear()
		;(checkIpApi as jest.Mock).mockResolvedValue(
			ipApi({ isProxy: true, org: "Cloudflare WARP", countryCode: "SG" })
		)
		const flagged = await service.checkVpn(ctx, request(), { appointmentId: APPOINTMENT_ID })
		expect(flagged.isVpn).toBe(false)
		expect(flagged.decision).toBe("warn")
		expect(flagged.reputationFlagged).toBe(true)
		expect(auditPayload().reason).toBe("vpn_warning")
		expect(auditPayload().vpnReason).toBe("reputation_flag")
		expect(auditPayload().clientIp).toBe(CARRIER_IP)

		auditValues.mockClear()
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ checked: false, countryCode: null }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())
		const inconclusive = await service.checkVpn(ctx, request(), {
			appointmentId: APPOINTMENT_ID,
		})
		expect(inconclusive.decision).toBe("inconclusive")
		expect(inconclusive.isVpn).toBe(false)
		expect(auditPayload().reason).toBe("vpn_check_inconclusive")
	})

	it("does not treat a quick VPN check as a passed location gate", async () => {
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({
				where: () => ({
					orderBy: () => ({
						limit: async () => [
							{
								payload: {
									appointmentId: APPOINTMENT_ID,
									allowed: true,
									stage: "check_vpn",
									reason: "vpn_check_clean",
									decision: "allow",
								},
								targetId: APPOINTMENT_ID,
								occurredAt: new Date(),
							},
						],
					}),
				}),
			}),
		})

		await expect(getRecentAllowedLocationAudit(USER_ID, APPOINTMENT_ID)).resolves.toBeNull()
	})
})

describe("LocationVerificationService.verifyLocation strict mode", () => {
	let service: LocationVerificationService

	beforeEach(() => {
		jest.clearAllMocks()
		;(env as { SESSION_VPN_GATE_MODE: string }).SESSION_VPN_GATE_MODE = "strict"
		service = new LocationVerificationService()
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [
						{
							enpUserId: USER_ID,
							clientUserId: "client-1",
							kind: "ren",
							appointmentPurpose: "notarization",
						},
					],
				}),
			}),
		})
		;(db.insert as jest.Mock).mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) })
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "PH",
			formattedAddress: "Manila",
			parsedAddress: null,
		})
	})

	it("still blocks a confirmed VPN exit before GPS country is considered", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({ checked: true, isVpn: true, ipData: { proxy: "yes", type: "VPN" } })
		)

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(false)
		expect(result.reason).toBe("vpn_detected")
		expect(getCountryFromCoordinates).not.toHaveBeenCalled()
	})

	it("still blocks when ip-api flags the address as a proxy", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ isProxy: true }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(false)
		expect(result.reason).toBe("vpn_detected")
	})

	it("still blocks a genuine IP-vs-GPS country mismatch", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ countryCode: "US" }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(false)
		expect(result.debugInfo?.errorCode).toBe("VPN_COUNTRY_MISMATCH")
	})

	it("hard-blocks the quick check", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ isProxy: true }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.checkVpn(ctx, request(), { appointmentId: APPOINTMENT_ID })

		expect(result.isVpn).toBe(true)
		expect(result.decision).toBe("block")
		expect(result.gateMode).toBe("strict")
	})
})
