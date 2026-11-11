import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common"

import { db } from "@/common/database/database.client"
import { FirmClientInviteService } from "@/modules/v1/firm-client-invite/firm-client-invite.service"
import { hashFirmClientInviteToken } from "@/modules/v1/firm-client-invite/lib/invite-token"
import { firmSubOrgIdForEnpUser, loadFirmBranding } from "@/modules/v1/sub-orgs/lib/firm-scope"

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
	loadFirmBranding: jest.fn(),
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
const loadFirmBrandingMock = loadFirmBranding as jest.MockedFunction<typeof loadFirmBranding>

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
	dbMock.select.mockReset()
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
			[{ name: "Armando" }],
			[{ id: "client-user-1" }],
			[],
			[
				{
					userId: "client-user-1",
					subOrgId: "personal-org-1",
					firmSubOrgId: null,
				},
			],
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

		const result = await service.accept({
			token: "valid-token-value",
			firstName: "Maria",
			lastName: "Santos",
			email: "client@firm.ph",
		})

		expect(result.ok).toBe(true)
		expect(updated[0]).toEqual(
			expect.objectContaining({
				firmSubOrgId: "firm-org-1",
			})
		)
		expect(updated[0]).not.toHaveProperty("subOrgId")
	})

	it("rejects an ENP accepting a client invite", async () => {
		mockSelectSequence([
			[inviteRow()],
			[{ name: "Armando" }],
			[{ id: "client-user-1" }],
			[{ userId: "client-user-1" }],
		])
		await expect(
			service.accept({
				token: "valid-token-value",
				firstName: "Maria",
				lastName: "Santos",
				email: "client@firm.ph",
			})
		).rejects.toBeInstanceOf(BadRequestException)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("rejects a client who already belongs to another firm", async () => {
		mockSelectSequence([
			[inviteRow()],
			[{ name: "Armando" }],
			[{ id: "client-user-1" }],
			[],
			[
				{
					userId: "client-user-1",
					subOrgId: "personal-org-1",
					firmSubOrgId: "other-firm",
				},
			],
			[{ id: "other-firm" }],
		])
		await expect(
			service.accept({
				token: "valid-token-value",
				firstName: "Maria",
				lastName: "Santos",
				email: "client@firm.ph",
			})
		).rejects.toBeInstanceOf(BadRequestException)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("rejects an unknown token", async () => {
		mockSelectSequence([[], [], []])
		await expect(
			service.accept({
				token: "missing-token-xx",
				firstName: "Maria",
				lastName: "Santos",
				email: "client@firm.ph",
			})
		).rejects.toBeInstanceOf(NotFoundException)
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
				activeContext: "personal" as const,
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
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
				},
			],
			[{ clientJoinToken: "enp-join-token-value" }],
		])
		const result = await service.ensureJoinLink({
			userId: "enp-1",
			sessionId: "s1",
			role: "enp",
			subOrgIds: ["firm-org-1"],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		})
		expect(result).toEqual({
			inviteUrl: "http://localhost:3000/join/firm/enp-join-token-value",
			orgName: "Armando",
		})
	})
})

describe("FirmClientInviteService.claimPendingInvitesForUser", () => {
	const service = new FirmClientInviteService({
		sendTransactional: jest.fn(),
	} as never)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("attaches a client whose invite was already accepted without firm_sub_org_id", async () => {
		mockSelectSequence([
			[],
			[
				inviteRow({
					acceptedAt: new Date("2026-08-18T00:00:00.000Z"),
					email: "client@firm.ph",
				}),
			],
			[{ name: "Maria Santos" }],
			[],
			[
				{
					userId: "client-user-1",
					subOrgId: "personal-org-1",
					firmSubOrgId: null,
				},
			],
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

		await service.claimPendingInvitesForUser("client-user-1", "client@firm.ph")

		expect(updated[0]).toEqual(
			expect.objectContaining({
				firmSubOrgId: "firm-org-1",
			})
		)
	})

	it("attaches from an unaccepted invite after a client profile already exists", async () => {
		mockSelectSequence([
			[],
			[inviteRow({ userId: null, acceptedAt: null })],
			[{ name: "Maria Santos" }],
			[],
			[
				{
					userId: "client-user-1",
					firmSubOrgId: null,
				},
			],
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

		await service.claimPendingInvitesForUser("client-user-1", "CLIENT@firm.ph")

		expect(updated[0]).toEqual(
			expect.objectContaining({
				firmSubOrgId: "firm-org-1",
			})
		)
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
		mockSelectSequence([[], [], [firmOrg()]])
		loadFirmBrandingMock.mockResolvedValue({
			subOrgId: "firm-org-1",
			name: "Armando",
			primaryColor: null,
			accentColor: null,
			logoUrl: "/v1/org-logos/logo-file-1",
			dashboardHeadline: null,
			dashboardTagline: null,
		})
		const result = await service.resolve("reusable-join-token-value")
		expect(result).toEqual({
			token: "reusable-join-token-value",
			kind: "qr",
			email: null,
			orgName: "Armando",
			photoUrl: "/v1/org-logos/logo-file-1",
		})
		expect(loadFirmBrandingMock).toHaveBeenCalledWith("firm-org-1")
	})

	it("resolves QR invites with a null photo when the firm has no logo", async () => {
		mockSelectSequence([[], [], [firmOrg()]])
		loadFirmBrandingMock.mockResolvedValue({
			subOrgId: "firm-org-1",
			name: "Armando",
			primaryColor: null,
			accentColor: null,
			logoUrl: null,
			dashboardHeadline: null,
			dashboardTagline: null,
		})
		const result = await service.resolve("reusable-join-token-value")
		expect(result.photoUrl).toBeNull()
		expect(result.orgName).toBe("Armando")
	})

	it("records a pending QR join without creating an account", async () => {
		mockSelectSequence([[], [], [firmOrg()], [], []])
		const inserted: Record<string, unknown>[] = []
		dbMock.insert.mockReturnValue({
			values: jest.fn((vals: Record<string, unknown>) => {
				inserted.push(vals)
				return Promise.resolve(undefined)
			}),
		})

		const result = await service.accept({
			token: "reusable-join-token-value",
			firstName: "New",
			lastName: "Client",
			email: "new.client@firm.ph",
		})

		expect(result.ok).toBe(true)
		expect(result.message).toContain("Armando")
		expect(inserted[0]).toEqual(
			expect.objectContaining({
				subOrgId: "firm-org-1",
				email: "new.client@firm.ph",
				invitedByEnpUserId: null,
			})
		)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("attributes a QR join to the ENP who owns the token", async () => {
		mockSelectSequence([[], [{ userId: "enp-1", subOrgId: "firm-org-1" }], [firmOrg()], [], []])
		const inserted: Record<string, unknown>[] = []
		dbMock.insert.mockReturnValue({
			values: jest.fn((vals: Record<string, unknown>) => {
				inserted.push(vals)
				return Promise.resolve(undefined)
			}),
		})

		const result = await service.accept({
			token: "enp-join-token-value",
			firstName: "New",
			lastName: "Client",
			email: "new.client@firm.ph",
		})

		expect(result.ok).toBe(true)
		expect(inserted[0]).toEqual(
			expect.objectContaining({
				subOrgId: "firm-org-1",
				email: "new.client@firm.ph",
				invitedByEnpUserId: "enp-1",
			})
		)
	})

	it("reassigns an existing client when their previous firm was deleted", async () => {
		mockSelectSequence([
			[],
			[{ userId: "enp-1", subOrgId: "firm-org-1" }],
			[firmOrg()],
			[{ id: "client-user-1" }],
			[],
			[
				{
					userId: "client-user-1",
					subOrgId: "personal-org-1",
					firmSubOrgId: "deleted-firm-1",
				},
			],
			[],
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

		const result = await service.accept({
			token: "enp-join-token-value",
			firstName: "Mavis",
			lastName: "Montesor",
			email: "mavismontesor@gmail.com",
		})

		expect(result.ok).toBe(true)
		expect(updated[0]).toEqual(
			expect.objectContaining({
				firmSubOrgId: "firm-org-1",
				invitedByEnpUserId: "enp-1",
			})
		)
	})

	it("requires an email for QR joins", async () => {
		mockSelectSequence([[], [firmOrg()]])
		await expect(
			service.accept({
				token: "reusable-join-token-value",
				firstName: "New",
				lastName: "Client",
				email: "   ",
			})
		).rejects.toBeInstanceOf(BadRequestException)
	})
})

describe("FirmClientInviteService.list", () => {
	const service = new FirmClientInviteService({
		sendTransactional: jest.fn(),
	} as never)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("includes QR-joined clients that have no invite row", async () => {
		const joinedAt = new Date("2026-08-17T07:00:00.000Z")
		mockSelectSequence([
			[
				{
					id: "firm-org-1",
					name: "Notario",
					kind: "firm",
					deletedAt: null,
				},
			],
			[],
			[
				{
					userId: "client-user-77",
					email: "vegaclarence77@gmail.com",
					userName: "Clarence Vega",
					firstName: "Clarence",
					lastName: "Vega",
					invitedByEnpUserId: "enp-1",
					createdAt: joinedAt,
					updatedAt: joinedAt,
				},
			],
			[
				{
					userId: "enp-1",
					firstName: "Ana",
					lastName: "Reyes",
					userName: "Ana Reyes",
				},
			],
		])

		const result = await service.list("firm-org-1", {
			userId: "admin-1",
			sessionId: "s1",
			role: "sub_org_admin",
			subOrgIds: ["firm-org-1"],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		})

		expect(result).toEqual([
			expect.objectContaining({
				id: "member:client-user-77",
				email: "vegaclarence77@gmail.com",
				name: "Clarence Vega",
				invitedByEnpName: "Ana Reyes",
				acceptedAt: joinedAt.toISOString(),
				userId: "client-user-77",
			}),
		])
	})
})
