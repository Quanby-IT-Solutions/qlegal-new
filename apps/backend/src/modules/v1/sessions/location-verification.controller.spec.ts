import { LocationVerificationController } from "./location-verification.controller"

jest.mock("@/config/api-versions.config", () => ({
	v1: {
		session: { locationVerification: new Proxy({}, { get: () => ({}) }) },
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		SESSION_UPLOAD_LOCATION_VERIFY_RATE_LIMIT_MAX: 10,
		SESSION_UPLOAD_LOCATION_VERIFY_RATE_LIMIT_WINDOW_MS: 60_000,
	},
}))

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	implement: () => ({ handler: (handler: unknown) => handler }),
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options?: { message?: string }
		) {
			super(options?.message ?? code)
		}
	},
}))

jest.mock("@thallesp/nestjs-better-auth", () => ({
	Session: () => () => undefined,
}))

jest.mock("./location-verification.service", () => ({
	LocationVerificationService: class LocationVerificationService {},
}))

jest.mock("@/common/rate-limit/sliding-window-rate-limit.service", () => ({
	SlidingWindowRateLimitService: class SlidingWindowRateLimitService {},
}))

type Handler = (args: { input: unknown; context: unknown }) => Promise<unknown>

const input = { latitude: 14.5547, longitude: 120.9947 }
const qlegal = { userId: "user-1", role: "client", subOrgIds: [] }

function setup() {
	const verifyUploadLocation = jest.fn().mockResolvedValue({ allowed: true })
	const check = jest.fn().mockResolvedValue(undefined)
	const controller = new LocationVerificationController(
		{ verifyUploadLocation } as never,
		{ check } as never
	)
	return { controller, verifyUploadLocation, check }
}

async function handlerFor(
	controller: LocationVerificationController,
	req: Record<string, unknown> = {}
) {
	return (await controller.verifyUploadLocation(
		req as never,
		{ user: { id: "user-1" } } as never
	)) as unknown as Handler
}

describe("LocationVerificationController.verifyUploadLocation rate limit", () => {
	it("checks a per-user sliding window before running the verification", async () => {
		const { controller, verifyUploadLocation, check } = setup()
		const handler = await handlerFor(controller)

		await handler({ input, context: { qlegal } })

		expect(check).toHaveBeenCalledWith("upload-location-verify:user-1", {
			limit: 10,
			windowMs: 60_000,
			message: expect.any(String),
		})
		// Deliberately fail-open: with failClosed, a Redis outage would 503 every upload verify.
		expect(check.mock.calls[0]![1]).not.toHaveProperty("failClosed")
		expect(verifyUploadLocation).toHaveBeenCalledTimes(1)
		expect(check.mock.invocationCallOrder[0]).toBeLessThan(
			verifyUploadLocation.mock.invocationCallOrder[0]!
		)
	})

	it("rejects with TOO_MANY_REQUESTS and never reaches the geocoder or VPN providers when over the limit", async () => {
		const { controller, verifyUploadLocation, check } = setup()
		const { ORPCError } = jest.requireMock("@orpc/server") as {
			ORPCError: new (code: string, options?: { message?: string }) => Error
		}
		check.mockRejectedValue(new ORPCError("TOO_MANY_REQUESTS", { message: "slow down" }))
		const handler = await handlerFor(controller)

		await expect(handler({ input, context: { qlegal } })).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
		expect(verifyUploadLocation).not.toHaveBeenCalled()
	})

	it("limits each user separately", async () => {
		const { controller, check } = setup()
		const other = (await controller.verifyUploadLocation(
			{} as never,
			{
				user: { id: "user-2" },
			} as never
		)) as unknown as Handler
		await other({ input, context: { qlegal: { ...qlegal, userId: "user-2" } } })
		expect(check).toHaveBeenCalledWith("upload-location-verify:user-2", expect.anything())
	})

	it("does not spend the user's budget on a partner-delegated call, which is refused first", async () => {
		const { controller, verifyUploadLocation, check } = setup()
		const handler = await handlerFor(controller, { partnerDelegation: { apiKeyId: "k" } })

		await expect(handler({ input, context: { qlegal } })).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(check).not.toHaveBeenCalled()
		expect(verifyUploadLocation).not.toHaveBeenCalled()
	})
})
