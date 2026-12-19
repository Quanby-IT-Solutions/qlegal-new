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
		SESSION_UPLOAD_LOCATION_TOKEN_TTL_MIN: 30,
		NODE_ENV: "test",
		SESSION_DEV_RELAX_LOCATION: undefined as string | undefined,
	},
}))

const testEnv = env as {
	NODE_ENV: string
	SESSION_DEV_RELAX_LOCATION: string | undefined
}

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
		testEnv.NODE_ENV = "test"
		testEnv.SESSION_DEV_RELAX_LOCATION = undefined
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

	it("skips geocoding in development when the relax flag is set, and still runs it in production", async () => {
		testEnv.NODE_ENV = "development"
		testEnv.SESSION_DEV_RELAX_LOCATION = "true"

		const relaxed = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})
		expect(relaxed.allowed).toBe(true)
		expect(relaxed.reason).toBe("in_philippines")
		expect(getCountryFromCoordinates).not.toHaveBeenCalled()
		expect(checkIpApi).not.toHaveBeenCalled()

		const upload = await service.verifyUploadLocation(ctx, request(), MANILA)
		expect(upload.allowed).toBe(true)
		expect(getCountryFromCoordinates).not.toHaveBeenCalled()

		testEnv.NODE_ENV = "production"
		testEnv.SESSION_DEV_RELAX_LOCATION = "true"
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())
		const production = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})
		expect(getCountryFromCoordinates).toHaveBeenCalled()
		expect(production.allowed).toBe(true)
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

	it("reuses a same-day (Asia/Manila) passed Philippines upload_location_verify row", async () => {
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({
				where: () => ({
					orderBy: () => ({
						limit: async () => [
							{
								eventType: "upload_location_verify",
								payload: {
									allowed: true,
									reason: "in_philippines",
									countryCode: "PH",
									stage: "verify_location",
								},
								targetId: USER_ID,
								occurredAt: new Date(),
							},
						],
					}),
				}),
			}),
		})

		const res = await getRecentAllowedLocationAudit(USER_ID, APPOINTMENT_ID)
		expect(res).not.toBeNull()
		expect(res?.reusedFromToday).toBe(true)
		expect(res?.payload.countryCode).toBe("PH")
	})

	it("does not reuse a failed or outside-Philippines upload_location_verify row", async () => {
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({
				where: () => ({
					orderBy: () => ({
						limit: async () => [
							{
								eventType: "upload_location_verify",
								payload: {
									allowed: false,
									reason: "outside_philippines",
									countryCode: "US",
									stage: "verify_location",
								},
								targetId: USER_ID,
								occurredAt: new Date(),
							},
						],
					}),
				}),
			}),
		})

		await expect(getRecentAllowedLocationAudit(USER_ID, APPOINTMENT_ID)).resolves.toBeNull()
	})

	it("does not reuse a Philippines upload_location_verify row from a previous Manila day", async () => {
		const yesterday = new Date(Date.now() - 26 * 60 * 60 * 1000)
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({
				where: () => ({
					orderBy: () => ({
						limit: async () => [
							{
								eventType: "upload_location_verify",
								payload: {
									allowed: true,
									reason: "in_philippines",
									countryCode: "PH",
									stage: "verify_location",
								},
								targetId: USER_ID,
								occurredAt: yesterday,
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

describe("LocationVerificationService.verifyUploadLocation", () => {
	let service: LocationVerificationService
	let auditValues: jest.Mock
	const clientCtx = {
		userId: "client-user-1",
		role: "client",
		subOrgIds: [],
	} as unknown as QlegalSessionContext

	beforeEach(() => {
		jest.clearAllMocks()
		service = new LocationVerificationService()
		auditValues = jest.fn().mockResolvedValue(undefined)
		;(db.insert as jest.Mock).mockReturnValue({ values: auditValues })
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "PH",
			formattedAddress: "Manila, Metro Manila, Philippines",
			parsedAddress: null,
		})
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())
	})

	function audit() {
		return auditValues.mock.calls[0]![0] as {
			eventType: string
			targetTable: string
			targetId: string
			actorUserId: string
			payload: Record<string, unknown>
		}
	}

	it("needs no appointment: no appointment lookup, and an allowed result writes an upload record (AC-47)", async () => {
		const result = await service.verifyUploadLocation(clientCtx, request(), MANILA)

		expect(result.allowed).toBe(true)
		expect(result.reason).toBe("in_philippines")
		expect(db.select).not.toHaveBeenCalled()
		expect(audit()).toMatchObject({
			eventType: "upload_location_verify",
			targetTable: "users",
			targetId: "client-user-1",
			actorUserId: "client-user-1",
			payload: { allowed: true, reason: "in_philippines" },
		})
		expect(audit().payload).not.toHaveProperty("appointmentId")
	})

	it("records blocked attempts too, never as an allowed row", async () => {
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "SG",
			formattedAddress: "Singapore",
			parsedAddress: null,
		})
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ countryCode: "SG" }))

		const result = await service.verifyUploadLocation(clientCtx, request(), {
			latitude: 1.3521,
			longitude: 103.8198,
		})

		expect(result.allowed).toBe(false)
		expect(result.reason).toBe("outside_philippines")
		expect(audit().eventType).toBe("upload_location_verify")
		expect(audit().payload.allowed).toBe(false)
	})

	it("blocks a VPN exit with the same lanes as the lobby", async () => {
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({ checked: true, isVpn: true, ipData: { proxy: "yes", type: "VPN" } })
		)

		const result = await service.verifyUploadLocation(clientCtx, request(), MANILA)

		expect(result.allowed).toBe(false)
		expect(result.reason).toBe("vpn_detected")
		expect(audit().payload.allowed).toBe(false)
	})

	it("resolves the client IP with the hardened helper: spoofable headers are ignored", async () => {
		const spoofed = {
			headers: {
				"cf-connecting-ip": "8.8.8.8",
				"x-real-ip": "8.8.4.4",
				"x-forwarded-for": `1.1.1.1, ${CARRIER_IP}`,
			},
			socket: { remoteAddress: "10.0.0.1" },
			ip: "10.0.0.1",
		} as unknown as Request

		await service.verifyUploadLocation(clientCtx, spoofed, MANILA)

		expect(checkIpApi).toHaveBeenCalledWith(CARRIER_IP)
	})

	it("fails closed when the audit write fails: an allowed verdict becomes server_error, not allowed", async () => {
		auditValues.mockRejectedValue(new Error("db down"))

		const result = await service.verifyUploadLocation(clientCtx, request(), MANILA)

		expect(auditValues).toHaveBeenCalledTimes(1)
		expect(result.allowed).toBe(false)
		expect(result.reason).toBe("server_error")
		expect(result.debugInfo?.errorCode).toBe("AUDIT_WRITE_FAILED")
	})

	it("keeps the real reason of a block when its audit write also fails", async () => {
		auditValues.mockRejectedValue(new Error("db down"))
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "SG",
			formattedAddress: "Singapore",
			parsedAddress: null,
		})
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ countryCode: "SG" }))

		const result = await service.verifyUploadLocation(clientCtx, request(), {
			latitude: 1.3521,
			longitude: 103.8198,
		})

		expect(result.allowed).toBe(false)
		expect(result.reason).toBe("outside_philippines")
	})

	it("returns the allowed verdict unchanged when the audit write succeeds", async () => {
		const result = await service.verifyUploadLocation(clientCtx, request(), MANILA)
		expect(result).toMatchObject({ allowed: true, reason: "in_philippines" })
	})

	it("requires an authenticated caller", async () => {
		await expect(service.verifyUploadLocation(null, request(), MANILA)).rejects.toMatchObject({
			code: "UNAUTHORIZED",
		})
		expect(auditValues).not.toHaveBeenCalled()
	})
})

describe("LocationVerificationService.verifyLocation audit shape (lobby unchanged)", () => {
	it("still writes an appointment-bound session_location_verify row", async () => {
		jest.clearAllMocks()
		const service = new LocationVerificationService()
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [
						{
							enpUserId: USER_ID,
							clientUserId: "c",
							kind: "ren",
							appointmentPurpose: "notarization",
						},
					],
				}),
			}),
		})
		const values = jest.fn().mockResolvedValue(undefined)
		;(db.insert as jest.Mock).mockReturnValue({ values })
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "PH",
			formattedAddress: "Manila",
			parsedAddress: null,
		})
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		await service.verifyLocation(ctx, request(), { ...MANILA, appointmentId: APPOINTMENT_ID })

		expect(values.mock.calls[0]![0]).toMatchObject({
			eventType: "session_location_verify",
			targetTable: "appointments",
			targetId: APPOINTMENT_ID,
			payload: { appointmentId: APPOINTMENT_ID, allowed: true },
		})
	})

	it("does not change the lobby verdict when its audit write fails (only uploads fail closed)", async () => {
		jest.clearAllMocks()
		const service = new LocationVerificationService()
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [
						{
							enpUserId: USER_ID,
							clientUserId: "c",
							kind: "ren",
							appointmentPurpose: "notarization",
						},
					],
				}),
			}),
		})
		;(db.insert as jest.Mock).mockReturnValue({
			values: jest.fn().mockRejectedValue(new Error("db down")),
		})
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "PH",
			formattedAddress: "Manila",
			parsedAddress: null,
		})
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result).toMatchObject({ allowed: true, reason: "in_philippines" })
	})
})

describe("LocationVerificationService responses carry no provider detail", () => {
	let service: LocationVerificationService
	let auditValues: jest.Mock
	let logError: jest.SpyInstance
	let logWarn: jest.SpyInstance
	const clientCtx = {
		userId: "client-user-1",
		role: "client",
		subOrgIds: [],
	} as unknown as QlegalSessionContext

	beforeEach(() => {
		jest.clearAllMocks()
		service = new LocationVerificationService()
		const log = (service as unknown as { log: { error: () => void; warn: () => void } }).log
		logError = jest.spyOn(log, "error").mockImplementation(() => undefined)
		logWarn = jest.spyOn(log, "warn").mockImplementation(() => undefined)
		auditValues = jest.fn().mockResolvedValue(undefined)
		;(db.insert as jest.Mock).mockReturnValue({ values: auditValues })
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "PH",
			formattedAddress: "Manila, Metro Manila, Philippines",
			parsedAddress: null,
		})
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())
	})

	const RAW_PROVIDER_MESSAGE = "The provided API key is invalid. key=AIzaSyFAKE-KEY-1234"

	it.each([
		["REQUEST_DENIED", "GOOGLE_MAPS_REQUEST_DENIED"],
		["OVER_QUERY_LIMIT", "GOOGLE_MAPS_QUOTA_EXCEEDED"],
		["NETWORK_ERROR", "LOCATION_SERVICE_NETWORK_ERROR"],
		["INVALID_REQUEST", "GOOGLE_MAPS_API_ERROR"],
	])(
		"never returns the raw geocoder error_message (%s), and logs it on the server instead",
		async (status, errorCode) => {
			;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
				countryCode: null,
				formattedAddress: null,
				parsedAddress: null,
				error: { status, message: RAW_PROVIDER_MESSAGE, statusCode: 403 },
			})

			const result = await service.verifyUploadLocation(clientCtx, request(), MANILA)

			expect(result.allowed).toBe(false)
			expect(result.debugInfo?.errorCode).toBe(errorCode)
			expect(result.debugInfo?.errorMessage).toBeTruthy()
			expect(JSON.stringify(result)).not.toContain(RAW_PROVIDER_MESSAGE)
			expect(JSON.stringify(result)).not.toContain("AIza")
			const logged = logError.mock.calls.map(call => String(call[0])).join("\n")
			expect(logged).toContain("GEOCODE_LOOKUP_FAILED")
			expect(logged).toContain(RAW_PROVIDER_MESSAGE)
			expect(logged).toContain(`requestId=${result.debugInfo?.requestId}`)
		}
	)

	it("a VPN_COUNTRY_MISMATCH response does not name the network or GPS country; the audit row and log keep it", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(
			ipApi({ countryCode: "US", isp: "Example ISP", org: "Example Org" })
		)
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({ checked: true, ipData: { country: "United States", isocode: "US" } })
		)

		const result = await service.verifyUploadLocation(clientCtx, request(), MANILA)

		expect(result.debugInfo?.errorCode).toBe("VPN_COUNTRY_MISMATCH")
		const body = JSON.stringify(result)
		expect(body).not.toMatch(/\bUS\b/)
		expect(body).not.toContain("United States")
		expect(body).not.toMatch(/Network country|GPS country/)
		expect(result.ipApiDetails?.countryCode).toBeNull()
		expect(result.vpnDetails).not.toHaveProperty("country")
		expect(result.vpnDetails).not.toHaveProperty("isocode")
		// Server side keeps the detail.
		const audit = auditValues.mock.calls[0]![0] as { payload: Record<string, any> }
		expect(audit.payload.ipApiDetails.countryCode).toBe("US")
		expect(audit.payload.vpnDetails.isocode).toBe("US")
		const warned = logWarn.mock.calls.map(call => String(call[0])).join("\n")
		expect(warned).toContain("VPN_COUNTRY_MISMATCH")
		expect(warned).toContain("ipCountry=US")
	})

	it("an IP-path mismatch response does not echo the addresses", async () => {
		;(checkVpnStatus as jest.Mock).mockResolvedValue(
			proxycheck({ checked: true, isVpn: true, ipData: { proxy: "yes", type: "VPN" } })
		)

		const result = await service.verifyUploadLocation(clientCtx, request(), {
			...MANILA,
			browserPublicIp: "203.0.114.50",
		})

		expect(result.debugInfo?.errorCode).toBe("VPN_IP_PATH_MISMATCH")
		expect(result.debugInfo?.errorMessage).not.toMatch(/\d+\.\d+\.\d+\.\d+/)
		expect(logWarn.mock.calls.map(call => String(call[0])).join("\n")).toContain("203.0.114.50")
	})

	it("an unexpected error returns a generic message, never the raw error text", async () => {
		;(getCountryFromCoordinates as jest.Mock).mockRejectedValue(
			new Error('relation "secret_table" does not exist')
		)

		const result = await service.verifyUploadLocation(clientCtx, request(), MANILA)

		expect(result.reason).toBe("server_error")
		expect(JSON.stringify(result)).not.toContain("secret_table")
		expect(logError.mock.calls.flat().map(String).join("\n")).toContain("SERVER_ERROR")
	})
})
