import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common"

import { db } from "@/common/database/database.client"
import { hashFirmClientInviteToken } from "@/modules/v1/firm-client-invite/lib/invite-token"
import { FirmClientInviteService } from "@/modules/v1/firm-client-invite/firm-client-invite.service"
import { firmSubOrgIdForEnpUser, firmSubOrgIdForOwner } from "@/modules/v1/sub-orgs/lib/firm-scope"

jest.mock("better-auth/crypto", () => ({
	hashPassword: jest.fn().mockResolvedValue("hashed-password"),
}))

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message)
			this.code = code
		}
	},
}))

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	firmSubOrgIdForEnpUser: jest.fn(),
	firmSubOrgIdForOwner: jest.fn(),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3000",
}))

const dbMock = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	transaction: jest.Mock
}

const firmSubOrgIdForEnpUserMock = firmSubOrgIdForEnpUser as jest.MockedFunction<
	typeof firmSubOrgIdForEnpUser
>
const firmSubOrgIdForOwnerMock = firmSubOrgIdForOwner as jest.MockedFunction<
	typeof firmSubOrgIdForOwner
>

function inviteRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "invite-1",
		subOrgId: "firm-org-1",
		email: "client@firm.ph",
		tokenHash: hashFirmClientInviteToken("valid-token-value"),
		expiresAt: new Date(Date.now() + 60 * 60 * 1000),
		acceptedAt: null,
		userId: "client-user-1",
		createdAt: new Date(),
		updatedAt: new Date(),
		...overrides,
	}
}

function chain(rows: unknown[]) {
	const api: Record<string, unknown> = {}
	const self = () => api
	api.from = jest.fn(self)
	api.innerJoin = jest.fn(self)
	api.leftJoin = jest.fn(self)
	api.where = jest.fn(self)
	api.orderBy = jest.fn().mockResolvedValue(rows)
	api.limit = jest.fn().mockResolvedValue(rows)
	return api
}

function mockSelectSequence(results: unknown[][]) {
	for (const rows of results) {
		dbMock.select.mockReturnValueOnce(chain(rows))
	}
}

describe("FirmClientInviteService.accept", () => {
	const service = new FirmClientInviteService({
		sendTransactional: jest.fn(),
	} as never)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("sets firm_sub_org_id without overwriting a personal subOrgId", async () => {
		mockSelectSequence([
			[inviteRow()],
			[],
			[
				{
					userId: "client-user-1",
					subOrgId: "personal-org-1",
					firmSubOrgId: null,
				},
			],
			[{ userId: "client-user-1" }],
		])
		const updated: Record<string, unknown>[] = []
		const tx = {
			update: jest.fn().mockReturnValue({
				set: jest.fn((vals: Record<string, unknown>) => {
					updated.push(vals)
					return { where: jest.fn().mockResolvedValue(undefined) }
				}),
			}),
			insert: jest.fn(),
			select: jest.fn(),
		}
		dbMock.transaction.mockImplementation(async (cb: (t: typeof tx) => unknown) => cb(tx))

		const result = await service.accept({ token: "valid-token-value" })

		expect(result.ok).toBe(true)
		expect(updated[0]).toEqual(
			expect.objectContaining({
				firmSubOrgId: "firm-org-1",
			})
		)
		expect(updated[0]).not.toHaveProperty("subOrgId")
	})

	it("rejects an ENP accepting a client invite", async () => {
		mockSelectSequence([[inviteRow()], [{ userId: "client-user-1" }]])
		await expect(service.accept({ token: "valid-token-value" })).rejects.toBeInstanceOf(
			BadRequestException
		)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("rejects a client who already belongs to another firm", async () => {
		mockSelectSequence([
			[inviteRow()],
			[],
			[
				{
					userId: "client-user-1",
					subOrgId: "personal-org-1",
					firmSubOrgId: "other-firm",
				},
			],
		])
		await expect(service.accept({ token: "valid-token-value" })).rejects.toBeInstanceOf(
			BadRequestException
		)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("rejects an unknown token", async () => {
		mockSelectSequence([[], []])
		await expect(service.accept({ token: "missing-token-xx" })).rejects.toBeInstanceOf(
			NotFoundException
		)
	})
})

describe("FirmClientInviteService.ensureJoinLink", () => {
	const service = new FirmClientInviteService({
		sendTransactional: jest.fn(),
	} as never)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("rejects an independent ENP", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue(null)
		await expect(
			service.ensureJoinLink({
				userId: "enp-1",
				sessionId: "s1",
				role: "enp",
				subOrgIds: [],
				complianceAuditAccess: false,
			})
		).rejects.toBeInstanceOf(ForbiddenException)
	})

	it("returns the reusable join URL for a firm ENP", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-org-1")
		mockSelectSequence([
			[
				{
					id: "firm-org-1",
					name: "Armando",
					kind: "firm",
					deletedAt: null,
					clientJoinToken: "reusable-join-token-value",
				},
			],
		])
		const result = await service.ensureJoinLink({
			userId: "enp-1",
			sessionId: "s1",
			role: "enp",
			subOrgIds: ["firm-org-1"],
			complianceAuditAccess: false,
		})
		expect(result).toEqual({
			inviteUrl: "http://localhost:3000/join/firm/reusable-join-token-value",
			orgName: "Armando",
		})
		expect(firmSubOrgIdForOwnerMock).not.toHaveBeenCalled()
	})
})

describe("FirmClientInviteService QR join", () => {
	const service = new FirmClientInviteService({
		sendTransactional: jest.fn(),
	} as never)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	function firmOrg(overrides: Record<string, unknown> = {}) {
		return {
			id: "firm-org-1",
			name: "Armando",
			kind: "firm",
			deletedAt: null,
			clientJoinToken: "reusable-join-token-value",
			...overrides,
		}
	}

	it("resolves a reusable QR token without a locked email", async () => {
		mockSelectSequence([[], [firmOrg()]])
		const result = await service.resolve("reusable-join-token-value")
		expect(result).toEqual({
			token: "reusable-join-token-value",
			kind: "qr",
			email: null,
			orgName: "Armando",
			needsPassword: true,
		})
	})

	it("joins a new client via QR without overwriting a personal workspace", async () => {
		mockSelectSequence([[], [firmOrg()], []])
		const insertedProfiles: Record<string, unknown>[] = []
		const tx = {
			insert: jest.fn((table: { name?: string }) => ({
				values: jest.fn((vals: Record<string, unknown>) => {
					if ("firmSubOrgId" in vals) insertedProfiles.push(vals)
					return Promise.resolve(undefined)
				}),
			})),
			update: jest.fn(),
			select: jest.fn(),
		}
		dbMock.transaction.mockImplementation(async (cb: (t: typeof tx) => unknown) => cb(tx))

		const result = await service.accept({
			token: "reusable-join-token-value",
			email: "new.client@firm.ph",
			password: "password1",
			name: "New Client",
		})

		expect(result.ok).toBe(true)
		expect(insertedProfiles[0]).toEqual(
			expect.objectContaining({
				firmSubOrgId: "firm-org-1",
			})
		)
		expect(insertedProfiles[0]).not.toHaveProperty("subOrgId")
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("requires an email for QR joins", async () => {
		mockSelectSequence([[], [firmOrg()]])
		await expect(
			service.accept({ token: "reusable-join-token-value", password: "password1" })
		).rejects.toBeInstanceOf(BadRequestException)
	})
})
