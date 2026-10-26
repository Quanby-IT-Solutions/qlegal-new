import { ForbiddenException, type ExecutionContext } from "@nestjs/common"
import { type Reflector } from "@nestjs/core"

const mockLimit = jest.fn()
const mockWhere = jest.fn(() => ({ limit: mockLimit }))
const mockFrom = jest.fn(() => ({ where: mockWhere }))
const mockSelect = jest.fn(() => ({ from: mockFrom }))

jest.mock("@/common/database/database.client", () => ({
	db: { select: mockSelect },
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn(() => ({ kind: "eq" })),
}))

jest.mock("@repo/db/schema", () => ({
	users: {
		id: "users.id",
		termsAcceptedAt: "users.termsAcceptedAt",
		kycNameReviewRequired: "users.kycNameReviewRequired",
	},
}))

const { PlatformEntryGuard } =
	require("./platform-entry.guard") as typeof import("./platform-entry.guard")

describe("PlatformEntryGuard", () => {
	function makeContext(req: Record<string, unknown>) {
		return {
			switchToHttp: () => ({ getRequest: () => req }),
			getHandler: () => Function.prototype,
			getClass: () => Function,
		} as unknown as ExecutionContext
	}

	function makeGuard(flags: { public?: boolean; optional?: boolean } = {}) {
		const reflector = {
			getAllAndOverride: jest.fn((key: string) => {
				if (key === "PUBLIC") return flags.public ?? false
				if (key === "OPTIONAL") return flags.optional ?? false
				return undefined
			}),
		} as unknown as Reflector
		return new PlatformEntryGuard(reflector)
	}

	function session(role = "client") {
		return { userId: "user-1", sessionId: "session-1", role }
	}

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("denies a protected API when terms were never accepted", async () => {
		mockLimit.mockResolvedValue([{ termsAcceptedAt: null }])
		const guard = makeGuard()

		await expect(
			guard.canActivate(
				makeContext({
					method: "GET",
					originalUrl: "/api/v1/appointments",
					qlegalSessionContext: session(),
				})
			)
		).rejects.toBeInstanceOf(ForbiddenException)
	})

	it("allows a protected API once terms are accepted", async () => {
		mockLimit.mockResolvedValue([{ termsAcceptedAt: new Date("2026-01-01T00:00:00.000Z") }])
		const guard = makeGuard()

		await expect(
			guard.canActivate(
				makeContext({
					method: "GET",
					originalUrl: "/api/v1/appointments",
					qlegalSessionContext: session(),
				})
			)
		).resolves.toBe(true)
	})

	it.each([
		["POST", "/api/v1/profile/me/accept-terms"],
		["GET", "/api/v1/profile/bootstrap"],
		["GET", "/api/v1/profile/me"],
		["GET", "/api/v1/profile/identity-latest-workflow-flags"],
		["POST", "/api/v1/onboarding/hyperverge/start"],
		["POST", "/api/auth/sign-out"],
		["GET", "/api/v1/health"],
	])("keeps the entry flow reachable: %s %s", async (method, originalUrl) => {
		const guard = makeGuard()

		await expect(
			guard.canActivate(makeContext({ method, originalUrl, qlegalSessionContext: session() }))
		).resolves.toBe(true)
		expect(mockSelect).not.toHaveBeenCalled()
	})

	it("still gates profile writes", async () => {
		mockLimit.mockResolvedValue([{ termsAcceptedAt: null, kycNameReviewRequired: false }])
		const guard = makeGuard()

		await expect(
			guard.canActivate(
				makeContext({
					method: "PUT",
					originalUrl: "/api/v1/profile/me",
					qlegalSessionContext: session(),
				})
			)
		).rejects.toBeInstanceOf(ForbiddenException)
	})

	it("allows the KYC name confirmation before terms are accepted", async () => {
		mockLimit.mockResolvedValue([{ termsAcceptedAt: null, kycNameReviewRequired: true }])
		const guard = makeGuard()

		await expect(
			guard.canActivate(
				makeContext({
					method: "PUT",
					originalUrl: "/api/v1/profile/me",
					qlegalSessionContext: session(),
				})
			)
		).resolves.toBe(true)
	})

	it("exempts platform operators, who have no acceptance UI", async () => {
		const guard = makeGuard()

		await expect(
			guard.canActivate(
				makeContext({
					method: "GET",
					originalUrl: "/api/v1/admin/users",
					qlegalSessionContext: session("admin"),
				})
			)
		).resolves.toBe(true)
		expect(mockSelect).not.toHaveBeenCalled()
	})

	it("leaves unauthenticated and public routes to the auth guards", async () => {
		const guard = makeGuard()
		await expect(
			guard.canActivate(makeContext({ method: "GET", originalUrl: "/api/v1/appointments" }))
		).resolves.toBe(true)

		const publicGuard = makeGuard({ public: true })
		await expect(
			publicGuard.canActivate(
				makeContext({
					method: "GET",
					originalUrl: "/api/v1/home/featured",
					qlegalSessionContext: session(),
				})
			)
		).resolves.toBe(true)
		expect(mockSelect).not.toHaveBeenCalled()
	})
})
