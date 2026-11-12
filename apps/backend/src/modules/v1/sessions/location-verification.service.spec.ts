import type { Request } from "express"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"

import { getCountryFromCoordinates } from "./lib/google-maps-geocode"
import { checkIpApi, type IpApiCheckResult } from "./lib/ip-api-client"
import { checkVpnStatus, type VpnCheckResult } from "./lib/proxycheck-client"
import { LocationVerificationService } from "./location-verification.service"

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

	it("still blocks a confirmed VPN exit", async () => {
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

	it("blocks a genuine IP-vs-GPS country mismatch and records the error code", async () => {
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi({ countryCode: "US" }))
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(false)
		expect(result.debugInfo?.errorCode).toBe("VPN_COUNTRY_MISMATCH")
		// VPN_DETECTED and VPN_COUNTRY_MISMATCH both persist reason "vpn_detected";
		// the error code is what makes them distinguishable in the audit trail.
		expect(auditPayload().errorCode).toBe("VPN_COUNTRY_MISMATCH")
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

	it("skips the location service in development when the local relax flag is set", async () => {
		testEnv.NODE_ENV = "development"
		testEnv.SESSION_DEV_RELAX_LOCATION = "true"

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(result.allowed).toBe(true)
		expect(result.reason).toBe("in_philippines")
		expect(getCountryFromCoordinates).not.toHaveBeenCalled()
		expect(checkIpApi).not.toHaveBeenCalled()
	})

	it("still calls the location service in production when the relax flag is set", async () => {
		testEnv.NODE_ENV = "production"
		testEnv.SESSION_DEV_RELAX_LOCATION = "true"
		;(checkIpApi as jest.Mock).mockResolvedValue(ipApi())
		;(checkVpnStatus as jest.Mock).mockResolvedValue(proxycheck())

		const result = await service.verifyLocation(ctx, request(), {
			...MANILA,
			appointmentId: APPOINTMENT_ID,
		})

		expect(getCountryFromCoordinates).toHaveBeenCalled()
		expect(result.allowed).toBe(true)
	})
})
