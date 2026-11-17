import { BadRequestException, NotFoundException } from "@nestjs/common"

import { db } from "@/common/database/database.client"
import { hashSubOrgAdminInviteToken } from "@/modules/v1/sub-org-admin-invite/lib/invite-token"
import { SubOrgAdminInviteService } from "@/modules/v1/sub-org-admin-invite/sub-org-admin-invite.service"

jest.mock("better-auth/crypto", () => ({
	hashPassword: jest.fn().mockResolvedValue("hashed-password"),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

const dbMock = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	transaction: jest.Mock
}

function inviteRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "invite-1",
		userId: null,
		subOrgId: "firm-org-1",
		email: "maria@firm.ph",
		adminName: "Maria Santos",
		tokenHash: hashSubOrgAdminInviteToken("valid-token-value"),
		expiresAt: new Date(Date.now() + 60 * 60 * 1000),
		acceptedAt: null,
		createdAt: new Date(),
		updatedAt: new Date(),
		...overrides,
	}
}

function mockSelectSequence(results: unknown[][]) {
	for (const rows of results) {
		dbMock.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					limit: jest.fn().mockResolvedValue(rows),
				}),
			}),
		})
	}
}

/** A tx `update…where` that can be awaited or `.returning()`'d (the invite is spent with a CAS). */
function spentWhere(rows: unknown[] = [{ id: "invite-1" }]) {
	return Object.assign(Promise.resolve(undefined), {
		returning: jest.fn().mockResolvedValue(rows),
	})
}

describe("SubOrgAdminInviteService", () => {
	const service = new SubOrgAdminInviteService()

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("resolves an active placeholder invite without a user row", async () => {
		mockSelectSequence([[inviteRow()], [{ name: "Quezon Branch" }]])

		const result = await service.resolve("valid-token-value")

		expect(result).toEqual({
			token: "valid-token-value",
			email: "maria@firm.ph",
			name: "Maria Santos",
			orgName: "Quezon Branch",
		})
	})

	it("rejects an unknown or already-used token", async () => {
		mockSelectSequence([[]])
		await expect(service.resolve("used-or-missing")).rejects.toBeInstanceOf(NotFoundException)
	})

	it("rejects an expired token", async () => {
		mockSelectSequence([[inviteRow({ expiresAt: new Date(Date.now() - 1000) })]])
		await expect(
			service.accept({ token: "valid-token-value", password: "password1" })
		).rejects.toBeInstanceOf(BadRequestException)
	})

	it("creates a user account from a placeholder invite on accept", async () => {
		mockSelectSequence([[inviteRow()], []])
		const inserted: Record<string, unknown>[] = []
		const tx = {
			insert: jest.fn().mockReturnValue({
				values: jest.fn((vals: Record<string, unknown>) => {
					inserted.push(vals)
					return Promise.resolve(undefined)
				}),
			}),
			update: jest.fn().mockReturnValue({
				set: jest.fn().mockReturnValue({
					where: jest.fn().mockImplementation(() => spentWhere()),
				}),
			}),
		}
		dbMock.transaction.mockImplementation(async (cb: (t: typeof tx) => unknown) => cb(tx))

		const result = await service.accept({ token: "valid-token-value", password: "password1" })

		expect(result.ok).toBe(true)
		expect(inserted).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					email: "maria@firm.ph",
					platformRole: "sub_org_admin",
				}),
				expect.objectContaining({
					providerId: "credential",
					password: "hashed-password",
				}),
			])
		)
		expect(tx.update).toHaveBeenCalled()
	})

	it("sets a password for a legacy provisioned user invite", async () => {
		mockSelectSequence([[inviteRow({ userId: "admin-user-1" })], []])
		const inserted: Record<string, unknown>[] = []
		const tx = {
			insert: jest.fn().mockReturnValue({
				values: jest.fn((vals: Record<string, unknown>) => {
					inserted.push(vals)
					return Promise.resolve(undefined)
				}),
			}),
			update: jest.fn().mockReturnValue({
				set: jest.fn().mockReturnValue({
					where: jest.fn().mockImplementation(() => spentWhere()),
				}),
			}),
		}
		dbMock.transaction.mockImplementation(async (cb: (t: typeof tx) => unknown) => cb(tx))

		const result = await service.accept({ token: "valid-token-value", password: "password1" })

		expect(result.ok).toBe(true)
		expect(inserted[0]).toMatchObject({
			accountId: "admin-user-1",
			providerId: "credential",
			userId: "admin-user-1",
			password: "hashed-password",
		})
	})

	it("rejects accept when a credential account already exists", async () => {
		mockSelectSequence([[inviteRow({ userId: "admin-user-1" })], [{ userId: "admin-user-1" }]])
		const updateWhere = jest.fn().mockResolvedValue(undefined)
		dbMock.update.mockReturnValue({
			set: jest.fn().mockReturnValue({ where: updateWhere }),
		})
		await expect(
			service.accept({ token: "valid-token-value", password: "password1" })
		).rejects.toBeInstanceOf(BadRequestException)
		expect(updateWhere).toHaveBeenCalled()
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("completes signup for a provisioned sub-org admin with the emailed invite token", async () => {
		mockSelectSequence([
			[inviteRow({ userId: "admin-user-1" })],
			[{ id: "admin-user-1", platformRole: "sub_org_admin", deletedAt: null }],
			[{ id: "firm-org-1" }],
			[],
		])
		const inserted: Record<string, unknown>[] = []
		const tx = {
			insert: jest.fn().mockReturnValue({
				values: jest.fn((vals: Record<string, unknown>) => {
					inserted.push(vals)
					return Promise.resolve(undefined)
				}),
			}),
			update: jest.fn().mockReturnValue({
				set: jest.fn().mockReturnValue({
					where: jest.fn().mockImplementation(() => spentWhere()),
				}),
			}),
		}
		dbMock.transaction.mockImplementation(async (cb: (t: typeof tx) => unknown) => cb(tx))

		const result = await service.completeSignup({
			token: "valid-token-value",
			email: "maria@firm.ph",
			password: "password1",
			name: "Maria Santos",
		})

		expect(result.ok).toBe(true)
		expect(inserted[0]).toMatchObject({
			accountId: "admin-user-1",
			providerId: "credential",
			userId: "admin-user-1",
			password: "hashed-password",
		})
		expect(tx.update).toHaveBeenCalled()
	})

	it("rejects completeSignup without a valid invite token", async () => {
		mockSelectSequence([[]])
		await expect(
			service.completeSignup({
				token: "missing-token",
				email: "maria@firm.ph",
				password: "password1",
			})
		).rejects.toBeInstanceOf(NotFoundException)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("rejects completeSignup when the token's invite is for another email", async () => {
		mockSelectSequence([[inviteRow()]])
		await expect(
			service.completeSignup({
				token: "valid-token-value",
				email: "other@example.com",
				password: "password1",
			})
		).rejects.toBeInstanceOf(NotFoundException)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})
})
