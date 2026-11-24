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
		insert: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: { BETTER_AUTH_SECRET: "test-secret" },
}))

const mockIsEmailMfaRequiredForUser = isEmailMfaRequiredForUser as jest.MockedFunction<
	typeof isEmailMfaRequiredForUser
>
const mockDb = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	delete: jest.Mock
}

function mockSelectChain(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ orderBy, limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, orderBy, limit }
}

function mockInsertChain(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const values = jest.fn().mockReturnValue({ returning })
	mockDb.insert.mockReturnValueOnce({ values })
	return { values, returning }
}

function mockUpdateChain() {
	const where = jest.fn().mockResolvedValue(undefined)
	const set = jest.fn().mockReturnValue({ where })
	mockDb.update.mockReturnValueOnce({ set })
	return { set, where }
}

describe("EmailMfaService.getStatus", () => {
	const service = new EmailMfaService({} as never)

	beforeEach(() => {
		jest.clearAllMocks()
		// The DB-role lookup is covered by the step-up integration spec (T-008 review M4).
		jest
			.spyOn(
				service as unknown as { loadAdminAllowList: () => Promise<boolean> },
				"loadAdminAllowList"
			)
			.mockResolvedValue(false)
	})

	it("returns MFA off without querying OTP rows", async () => {
		mockIsEmailMfaRequiredForUser.mockResolvedValue(false)

		const result = await service.getStatus({ userId: "user-1", sessionId: "sess-1" })

		expect(result).toEqual({
			enabled: false,
			mfaVerified: true,
			expiresAt: null,
			resendAvailableAt: null,
			adminAllowList: false,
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
			adminAllowList: false,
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
			adminAllowList: false,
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
			adminAllowList: false,
		})
	})
})

describe("EmailMfaService.requestOtp", () => {
	const sendTransactional = jest.fn()
	const service = new EmailMfaService({ sendTransactional } as never)

	/** Pending MFA challenge on the session, plus the user row the send needs. */
	function mockPendingChallenge() {
		mockSelectChain([{ mfaRequiredAt: new Date(), mfaVerifiedAt: null }])
		mockSelectChain([{ id: "user-1", name: "Ada", email: "ada@yahoo.com" }])
	}

	function activeOtpRow(overrides: Record<string, unknown> = {}) {
		return {
			id: "otp-1",
			userId: "user-1",
			sessionId: "sess-1",
			codeHash: "previous-hash",
			expiresAt: new Date(Date.now() + 4 * 60_000),
			resendAvailableAt: new Date(Date.now() - 1_000),
			lastSentAt: new Date(Date.now() - 61_000),
			sendCount: 1,
			...overrides,
		}
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockIsEmailMfaRequiredForUser.mockResolvedValue(true)
	})

	it("opens the resend window well before the code expires", async () => {
		mockPendingChallenge()
		mockSelectChain([])
		mockInsertChain([{ id: "otp-1" }])

		const result = await service.requestOtp({
			userId: "user-1",
			sessionId: "sess-1",
			requestIp: null,
		})

		// Regression guard: these were once the same instant, which left "Resend code" disabled
		// for the code's entire lifetime — a single undelivered email then locked the user out of
		// sign-in for five minutes with no way to ask for another.
		expect(new Date(result.resendAvailableAt).getTime()).toBeLessThan(
			new Date(result.expiresAt).getTime()
		)
		expect(sendTransactional).toHaveBeenCalledWith(
			"ada@yahoo.com",
			"login_mfa_otp",
			expect.objectContaining({ expiresMinutes: "5" })
		)
	})

	it("sends the first code on sign-in, with no resend asked for", async () => {
		// Reported from staging: no email arrived until "Resend code" was pressed. The
		// session hook marked the session as needing MFA and nothing sent one — only the
		// OAuth callback asked. `onMfaChallengeRequired` now makes the same implicit request
		// the OAuth path makes, and an implicit request on a session with no live code has
		// to actually deliver one.
		mockPendingChallenge()
		mockSelectChain([])
		mockInsertChain([{ id: "otp-1" }])

		await service.requestOtp({ userId: "user-1", sessionId: "sess-1", requestIp: null })

		expect(sendTransactional).toHaveBeenCalledTimes(1)
		expect(sendTransactional).toHaveBeenCalledWith(
			"ada@yahoo.com",
			"login_mfa_otp",
			expect.objectContaining({ name: "Ada" })
		)
	})

	it("reuses the active code without emailing when the request is not an explicit resend", async () => {
		const row = activeOtpRow()
		mockPendingChallenge()
		mockSelectChain([row])

		const result = await service.requestOtp({
			userId: "user-1",
			sessionId: "sess-1",
			requestIp: null,
		})

		expect(sendTransactional).not.toHaveBeenCalled()
		expect(result.expiresAt).toBe(row.expiresAt.toISOString())
	})

	it("sends a fresh code on an explicit resend once the cooldown has passed", async () => {
		const row = activeOtpRow()
		mockPendingChallenge()
		mockSelectChain([row])
		const update = mockUpdateChain()

		const result = await service.requestOtp({
			userId: "user-1",
			sessionId: "sess-1",
			requestIp: null,
			resend: true,
		})

		expect(sendTransactional).toHaveBeenCalledTimes(1)
		// A new code replaces the old one, and the send counter advances.
		const written = update.set.mock.calls[0][0] as { codeHash: string; sendCount: number }
		expect(written.codeHash).not.toBe(row.codeHash)
		expect(written.sendCount).toBe(2)
		expect(new Date(result.expiresAt).getTime()).toBeGreaterThan(row.expiresAt.getTime())
	})

	it("throws instead of silently succeeding when an explicit resend is still cooling down", async () => {
		mockPendingChallenge()
		mockSelectChain([activeOtpRow({ resendAvailableAt: new Date(Date.now() + 30_000) })])

		await expect(
			service.requestOtp({
				userId: "user-1",
				sessionId: "sess-1",
				requestIp: null,
				resend: true,
			})
		).rejects.toThrow("You can send a new code in a moment.")
		expect(sendTransactional).not.toHaveBeenCalled()
	})

	it("restores the previous challenge when a resend email fails", async () => {
		const row = activeOtpRow()
		mockPendingChallenge()
		mockSelectChain([row])
		const attempt = mockUpdateChain()
		const rollback = mockUpdateChain()
		sendTransactional.mockRejectedValueOnce(new Error("Resend error 403: domain is not verified"))

		await expect(
			service.requestOtp({
				userId: "user-1",
				sessionId: "sess-1",
				requestIp: null,
				resend: true,
			})
		).rejects.toThrow("domain is not verified")

		// The code the user may already be holding must keep working.
		expect(attempt.set).toHaveBeenCalled()
		const restored = rollback.set.mock.calls[0][0] as { codeHash: string; sendCount: number }
		expect(restored.codeHash).toBe(row.codeHash)
		expect(restored.sendCount).toBe(row.sendCount)
	})
})
