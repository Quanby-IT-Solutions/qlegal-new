import { isEmailMfaRequiredForUser } from "@repo/auth/mfa-requirement"

import { db } from "@/common/database/database.client"

import { EmailMfaService } from "./email-mfa.service"

jest.mock("@/services/email/email-adapter", () => ({
	EMAIL_ADAPTER: "EMAIL_ADAPTER",
}))

jest.mock("@repo/auth", () => ({
	notifyAuthenticatedAccess: jest.fn(),
}))

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string } = {}
		) {
			super(options.message)
		}
	},
}))

jest.mock("@repo/auth/mfa-requirement", () => ({
	isEmailMfaRequiredForUser: jest.fn(),
	invalidateEmailMfaPreferenceCache: jest.fn(),
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy(
		{},
		{
			get: (_target, property) => String(property),
		}
	)
	return {
		emailVerificationOtps: table,
		sessions: table,
		users: table,
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: { BETTER_AUTH_SECRET: "test-secret" },
}))

const mockIsEmailMfaRequiredForUser = isEmailMfaRequiredForUser as jest.MockedFunction<
	typeof isEmailMfaRequiredForUser
>
const mockDb = db as unknown as { select: jest.Mock }

function mockSelectChain(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ orderBy, limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, orderBy, limit }
}

describe("EmailMfaService.getStatus", () => {
	const service = new EmailMfaService({} as never)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns MFA off without querying OTP rows", async () => {
		mockIsEmailMfaRequiredForUser.mockResolvedValue(false)

		const result = await service.getStatus({ userId: "user-1", sessionId: "sess-1" })

		expect(result).toEqual({
			enabled: false,
			mfaVerified: true,
			expiresAt: null,
			resendAvailableAt: null,
		})
		expect(mockDb.select).not.toHaveBeenCalled()
	})

	it("returns verified when MFA is on and session already verified", async () => {
		mockIsEmailMfaRequiredForUser.mockResolvedValue(true)
		mockSelectChain([{ mfaRequiredAt: new Date(), mfaVerifiedAt: new Date() }])

		const result = await service.getStatus({ userId: "user-1", sessionId: "sess-1" })

		expect(result).toEqual({
			enabled: true,
			mfaVerified: true,
			expiresAt: null,
			resendAvailableAt: null,
		})
		expect(mockDb.select).toHaveBeenCalledTimes(1)
	})

	it("returns unverified when MFA is required and no active OTP exists", async () => {
		mockIsEmailMfaRequiredForUser.mockResolvedValue(true)
		mockSelectChain([{ mfaRequiredAt: new Date(), mfaVerifiedAt: null }])
		mockSelectChain([])

		const result = await service.getStatus({ userId: "user-1", sessionId: "sess-1" })

		expect(result).toEqual({
			enabled: true,
			mfaVerified: false,
			expiresAt: null,
			resendAvailableAt: null,
		})
	})

	it("treats MFA as off when preference read resolves false", async () => {
		mockIsEmailMfaRequiredForUser.mockResolvedValue(false)

		const result = await service.getStatus({ userId: "user-1", sessionId: "sess-1" })

		expect(result).toEqual({
			enabled: false,
			mfaVerified: true,
			expiresAt: null,
			resendAvailableAt: null,
		})
	})
})
