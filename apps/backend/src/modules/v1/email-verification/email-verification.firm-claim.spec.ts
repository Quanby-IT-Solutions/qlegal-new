import { createHash } from "node:crypto"

import { db } from "@/common/database/database.client"
import { EmailVerificationService } from "@/modules/v1/email-verification/email-verification.service"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			public code: string,
			opts?: { message?: string }
		) {
			super(opts?.message)
		}
	},
}))

jest.mock("@/config/env.config", () => ({
	env: { BETTER_AUTH_SECRET: "test-pepper", NODE_ENV: "test" },
}))

jest.mock("@/modules/v1/firm-client-invite/firm-client-invite.service", () => ({
	FirmClientInviteService: class FirmClientInviteService {},
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn(), transaction: jest.fn() },
}))

const dbMock = db as unknown as { select: jest.Mock; transaction: jest.Mock }

function chain(rows: unknown[]) {
	const api: Record<string, unknown> = {}
	const self = () => api
	api.from = jest.fn(self)
	api.where = jest.fn(self)
	api.orderBy = jest.fn(self)
	api.limit = jest.fn().mockResolvedValue(rows)
	return api
}

function hashFor(userId: string, otp: string) {
	return createHash("sha256").update(`test-pepper:${userId}:${otp}`, "utf8").digest("hex")
}

describe("EmailVerificationService.verifyOtp firm client claim (T-014 F2)", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		dbMock.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
			cb({
				update: () => ({ set: () => ({ where: jest.fn().mockResolvedValue(undefined) }) }),
			})
		)
	})

	function arrange(emailVerified: boolean) {
		dbMock.select
			.mockReturnValueOnce(
				chain([{ id: "u1", name: "Maria", email: "maria@example.ph", emailVerified }])
			)
			.mockReturnValueOnce(
				chain([{ codeHash: hashFor("u1", "123456"), expiresAt: new Date(Date.now() + 60_000) }])
			)
	}

	it("claims pending firm client invites once the email is proven", async () => {
		const claimPendingInvitesForUser = jest.fn().mockResolvedValue(undefined)
		const service = new EmailVerificationService(
			{} as never,
			{
				claimPendingInvitesForUser,
			} as never
		)
		arrange(false)

		await expect(service.verifyOtp({ userId: "u1", otp: "123456" })).resolves.toEqual({ ok: true })
		expect(claimPendingInvitesForUser).toHaveBeenCalledWith("u1", "maria@example.ph")
	})

	it("still verifies when the claim fails", async () => {
		const claimPendingInvitesForUser = jest.fn().mockRejectedValue(new Error("db down"))
		const service = new EmailVerificationService(
			{} as never,
			{
				claimPendingInvitesForUser,
			} as never
		)
		arrange(false)

		await expect(service.verifyOtp({ userId: "u1", otp: "123456" })).resolves.toEqual({ ok: true })
	})

	it("does not claim on a wrong code", async () => {
		const claimPendingInvitesForUser = jest.fn()
		const service = new EmailVerificationService(
			{} as never,
			{
				claimPendingInvitesForUser,
			} as never
		)
		arrange(false)

		await expect(service.verifyOtp({ userId: "u1", otp: "000000" })).rejects.toThrow("Invalid OTP")
		expect(claimPendingInvitesForUser).not.toHaveBeenCalled()
	})
})
