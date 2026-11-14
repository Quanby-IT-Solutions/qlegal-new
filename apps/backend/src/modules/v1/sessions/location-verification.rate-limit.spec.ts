import type { Request } from "express"

import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import { getCountryFromCoordinates } from "./lib/google-maps-geocode"
import { checkIpApi } from "./lib/ip-api-client"
import { checkVpnStatus } from "./lib/proxycheck-client"
import { LocationVerificationController } from "./location-verification.controller"
import { LocationVerificationService } from "./location-verification.service"

/**
 * End-to-end check of the upload verify rate limit: the REAL SlidingWindowRateLimitService (its
 * in-process fallback, since no Redis client is configured) and the REAL LocationVerificationService,
 * wired into the real controller. Only the database and the geocoder / VPN reputation providers are
 * mocked, so the test can prove that a rate-limited call never reaches them.
 */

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
		SESSION_UPLOAD_LOCATION_VERIFY_RATE_LIMIT_MAX: 10,
		SESSION_UPLOAD_LOCATION_VERIFY_RATE_LIMIT_WINDOW_MS: 60_000,
		NODE_ENV: "test",
	},
}))
jest.mock("@/config/api-versions.config", () => ({
	v1: { session: { locationVerification: new Proxy({}, { get: () => ({}) }) } },
}))
jest.mock("@orpc/nest", () => ({ Implement: () => () => undefined }))
jest.mock("@orpc/server", () => ({
	implement: () => ({ handler: (handler: unknown) => handler }),
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options?: { message?: string; data?: unknown }
		) {
			super(options?.message ?? code)
		}
	},
}))
jest.mock("@thallesp/nestjs-better-auth", () => ({ Session: () => () => undefined }))

type Handler = (args: { input: unknown; context: unknown }) => Promise<{ allowed: boolean }>

const LIMIT = 10
const WINDOW_MS = 60_000
const MANILA = { latitude: 14.5547, longitude: 120.9947, accuracyMeters: 25 }

function providerCalls(): number {
	return (
		(getCountryFromCoordinates as jest.Mock).mock.calls.length +
		(checkIpApi as jest.Mock).mock.calls.length +
		(checkVpnStatus as jest.Mock).mock.calls.length
	)
}

function setup() {
	// No Redis client: the limiter uses its process-local sliding window, driven by Date.now().
	const limiter = new SlidingWindowRateLimitService({ getClient: () => null } as never)
	const controller = new LocationVerificationController(new LocationVerificationService(), limiter)
	const handlers = new Map<string, Handler>()
	async function verify(userId: string) {
		let handler = handlers.get(userId)
		if (!handler) {
			handler = (await controller.verifyUploadLocation(
				{ headers: {}, ip: "175.176.30.40", socket: { remoteAddress: "175.176.30.40" } } as Request,
				{ user: { id: userId } } as never
			)) as unknown as Handler
			handlers.set(userId, handler)
		}
		return handler({
			input: MANILA,
			context: { qlegal: { userId, role: "client", subOrgIds: [] } },
		})
	}
	return { verify }
}

describe("upload location verify rate limit (real limiter, real service, mocked providers)", () => {
	beforeEach(() => {
		jest.useFakeTimers({ now: new Date("2026-11-14T00:00:00.000Z") })
		jest.clearAllMocks()
		;(db.insert as jest.Mock).mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) })
		;(getCountryFromCoordinates as jest.Mock).mockResolvedValue({
			countryCode: "PH",
			formattedAddress: "Manila, Metro Manila, Philippines",
			parsedAddress: null,
		})
		;(checkIpApi as jest.Mock).mockResolvedValue({
			checked: true,
			isProxy: false,
			isHosting: false,
			countryCode: "PH",
			transportMode: "insecure_http",
			authoritative: false,
		})
		;(checkVpnStatus as jest.Mock).mockResolvedValue({ checked: false, isVpn: false, ipData: null })
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	it("allows 10 calls, rejects the 11th without touching any provider, and recovers after the window", async () => {
		const { verify } = setup()

		for (let call = 1; call <= LIMIT; call++) {
			await expect(verify("user-1")).resolves.toMatchObject({ allowed: true })
		}
		const callsAfterAllowed = providerCalls()
		expect(callsAfterAllowed).toBeGreaterThan(0)
		expect((db.insert as jest.Mock).mock.calls).toHaveLength(LIMIT)

		await expect(verify("user-1")).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" })
		// The rejected call reached no geocoder, VPN provider, or audit write.
		expect(providerCalls()).toBe(callsAfterAllowed)
		expect((db.insert as jest.Mock).mock.calls).toHaveLength(LIMIT)

		// Still inside the window: still limited.
		jest.advanceTimersByTime(WINDOW_MS - 1)
		await expect(verify("user-1")).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" })
		expect(providerCalls()).toBe(callsAfterAllowed)

		// Past the window: allowed again.
		jest.advanceTimersByTime(2)
		await expect(verify("user-1")).resolves.toMatchObject({ allowed: true })
		expect(providerCalls()).toBeGreaterThan(callsAfterAllowed)
	})

	it("does not limit a second user who is not over their own budget", async () => {
		const { verify } = setup()
		for (let call = 1; call <= LIMIT; call++) await verify("user-1")
		await expect(verify("user-1")).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" })

		await expect(verify("user-2")).resolves.toMatchObject({ allowed: true })
	})
})
