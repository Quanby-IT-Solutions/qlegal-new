import { ForbiddenException, type ExecutionContext } from "@nestjs/common"
import { type Reflector } from "@nestjs/core"

const mockLimit = jest.fn()
const mockWhere = jest.fn(() => ({ limit: mockLimit }))
const mockFrom = jest.fn(() => ({ where: mockWhere }))
const mockSelect = jest.fn(() => ({ from: mockFrom }))
const mockValues = jest.fn()
const mockInsert = jest.fn(() => ({ values: mockValues }))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: mockSelect,
		insert: mockInsert,
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn(() => ({ kind: "eq" })),
}))

jest.mock("@repo/auth/mfa-requirement", () => ({
	isEmailMfaRequiredForUser: jest.fn(async () => true),
	invalidateEmailMfaPreferenceCache: jest.fn(),
}))

jest.mock("@repo/db/schema", () => ({
	auditEvents: "audit_events",
	sessions: {
		id: "sessions.id",
		mfaRequiredAt: "sessions.mfaRequiredAt",
		mfaVerifiedAt: "sessions.mfaVerifiedAt",
	},
	users: {
		id: "users.id",
		emailVerified: "users.emailVerified",
	},
}))

const { EmailVerifiedGuard } =
	require("./email-verified.guard") as typeof import("./email-verified.guard")

describe("EmailVerifiedGuard", () => {
	function makeContext(req: Record<string, unknown>) {
		return {
			switchToHttp: () => ({
				getRequest: () => req,
			}),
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
		return new EmailVerifiedGuard(reflector)
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockValues.mockResolvedValue(undefined)
	})

	it("denies and audits a protected API when session context is absent", async () => {
		const guard = makeGuard()
		await expect(
			guard.canActivate(
				makeContext({
					method: "GET",
					originalUrl: "/api/v1/profile/dashboard?_=/auth/",
				})
			)
		).rejects.toThrow("Authentication required")
		expect(mockInsert).toHaveBeenCalledWith("audit_events")
		expect(mockValues).toHaveBeenCalledWith(
			expect.objectContaining({
				eventType: "authentication_session_context_missing",
				payload: {
					reason: "missing_session_context",
					method: "GET",
					path: "/api/v1/profile/dashboard",
				},
			})
		)
	})

	it("allows health probes without requiring session context", async () => {
		const guard = makeGuard()
		await expect(
			guard.canActivate(makeContext({ method: "GET", originalUrl: "/api/v1/health/ready" }))
		).resolves.toBe(true)
		await expect(
			guard.canActivate(makeContext({ method: "GET", originalUrl: "/api/v1/health/live" }))
		).resolves.toBe(true)
		expect(mockInsert).not.toHaveBeenCalled()
	})

	it("allows @AllowAnonymous routes without requiring session context", async () => {
		const guard = makeGuard({ public: true })
		await expect(
			guard.canActivate(makeContext({ method: "GET", originalUrl: "/api/v1/maintenance/status" }))
		).resolves.toBe(true)
		expect(mockInsert).not.toHaveBeenCalled()
	})

	it("allows @OptionalAuth routes without a session", async () => {
		const guard = makeGuard({ optional: true })
		await expect(
			guard.canActivate(makeContext({ method: "GET", originalUrl: "/api/v1/some-optional" }))
		).resolves.toBe(true)
		expect(mockInsert).not.toHaveBeenCalled()
	})

	it("allows genuine auth paths without requiring session context", async () => {
		const guard = makeGuard()
		await expect(
			guard.canActivate(makeContext({ originalUrl: "/api/v1/auth/sign-in?next=/dashboard" }))
		).resolves.toBe(true)
		expect(mockInsert).not.toHaveBeenCalled()
	})

	it("allows MFA endpoints without DB checks", async () => {
		const guard = makeGuard()
		await expect(
			guard.canActivate(makeContext({ originalUrl: "/api/v1/email/mfa/status" }))
		).resolves.toBe(true)
		expect(mockSelect).not.toHaveBeenCalled()
	})

	it("does not allowlist the removed admin-session MFA bypass path (ATH-2)", async () => {
		mockLimit.mockResolvedValueOnce([{ mfaRequiredAt: new Date(), mfaVerifiedAt: null }])

		const guard = makeGuard()
		await expect(
			guard.canActivate(
				makeContext({
					originalUrl: "/api/v1/email/mfa/admin-session/verify",
					qlegalSessionContext: { userId: "u1", sessionId: "s1" },
				})
			)
		).rejects.toThrow(ForbiddenException)
	})

	it("allows dev bootstrap endpoints without DB checks", async () => {
		const guard = makeGuard()
		await expect(
			guard.canActivate(makeContext({ originalUrl: "/api/v1/dev/sync-admin-role" }))
		).resolves.toBe(true)
		expect(mockSelect).not.toHaveBeenCalled()
	})

	it("allows sessions that do not require MFA", async () => {
		mockLimit
			.mockResolvedValueOnce([{ mfaRequiredAt: null, mfaVerifiedAt: null }])
			.mockResolvedValueOnce([{ emailVerified: true }])

		const guard = makeGuard()
		await expect(
			guard.canActivate(
				makeContext({
					originalUrl: "/api/v1/profile/dashboard?_=/auth/",
					qlegalSessionContext: { userId: "u1", sessionId: "s1" },
				})
			)
		).resolves.toBe(true)
	})

	it("blocks protected APIs when an MFA-required session is not verified", async () => {
		mockLimit.mockResolvedValueOnce([{ mfaRequiredAt: new Date(), mfaVerifiedAt: null }])

		const guard = makeGuard()
		await expect(
			guard.canActivate(
				makeContext({
					originalUrl: "/api/v1/profile/dashboard",
					qlegalSessionContext: { userId: "u1", sessionId: "s1" },
				})
			)
		).rejects.toThrow(ForbiddenException)
	})

	it("names the reason as a code a client can branch on, not only as prose", async () => {
		mockLimit.mockResolvedValueOnce([{ mfaRequiredAt: new Date(), mfaVerifiedAt: null }])

		const guard = makeGuard()
		const error: unknown = await guard
			.canActivate(
				makeContext({
					originalUrl: "/api/v1/profile/dashboard",
					qlegalSessionContext: { userId: "u1", sessionId: "s1" },
				})
			)
			.catch((e: unknown) => e)
		expect(error).toBeInstanceOf(ForbiddenException)
		expect((error as ForbiddenException).getResponse()).toEqual({
			message: "MFA required",
			error: { code: "MFA_REQUIRED" },
		})
	})

	it("allows protected APIs after the required MFA session is verified", async () => {
		mockLimit
			.mockResolvedValueOnce([{ mfaRequiredAt: new Date(), mfaVerifiedAt: new Date() }])
			.mockResolvedValueOnce([{ emailVerified: true }])

		const guard = makeGuard()
		await expect(
			guard.canActivate(
				makeContext({
					originalUrl: "/api/v1/profile/dashboard",
					qlegalSessionContext: { userId: "u1", sessionId: "s1" },
				})
			)
		).resolves.toBe(true)
	})
})
