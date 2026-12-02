import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	NotFoundException,
} from "@nestjs/common"

import { db } from "@/common/database/database.client"
import {
	CLIENT_JOIN_ONLY_MESSAGE,
	FirmClientInviteService,
} from "@/modules/v1/firm-client-invite/firm-client-invite.service"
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

function captureTx(
	casRows: unknown[] = [{ id: "invite-1" }],
	lockedAccount: { platformRole: string } = { platformRole: "none" }
) {
	const updated: Record<string, unknown>[] = []
	const tx = {
		update: jest.fn().mockReturnValue({
			set: jest.fn((vals: Record<string, unknown>) => {
				updated.push(vals)
				// Awaitable for plain updates; `.returning()` for the CAS invite accept.
				const whereResult = Object.assign(Promise.resolve(undefined), {
					returning: jest.fn().mockResolvedValue(casRows),
				})
				return { where: jest.fn().mockReturnValue(whereResult) }
			}),
		}),
		insert: jest.fn(),
		// L-a: the join re-reads the account under `for update`.
		select: jest.fn().mockReturnValue({
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					for: jest.fn().mockResolvedValue([lockedAccount]),
				}),
			}),
		}),
	}
	dbMock.transaction.mockImplementation(async (cb: (t: typeof tx) => unknown) => cb(tx))
	return updated
}

const signedIn = (userId = "client-user-1") => ({ userId }) as never

describe("FirmClientInviteService.accept", () => {
	const service = new FirmClientInviteService({
		sendTransactional: jest.fn(),
	} as never)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("sets firm_sub_org_id for the signed-in invitee without overwriting a personal subOrgId", async () => {
		mockSelectSequence([
			[inviteRow()],
			[{ name: "Armando" }],
			[{ email: "Client@firm.ph" }],
			[],
			[
				{
					userId: "client-user-1",
					subOrgId: "personal-org-1",
					firmSubOrgId: null,
				},
			],
		])
		const updated = captureTx()

		const result = await service.accept(
			{
				token: "valid-token-value",
				firstName: "Maria",
				lastName: "Santos",
				email: "client@firm.ph",
			},
			signedIn()
		)

		expect(result.ok).toBe(true)
		expect(result.status).toBe("joined")
		expect(updated[0]).toEqual(
			expect.objectContaining({
				firmSubOrgId: "firm-org-1",
			})
		)
		expect(updated[0]).not.toHaveProperty("subOrgId")
	})

	it("F1: an anonymous email-invite accept never attaches the existing account", async () => {
		mockSelectSequence([[inviteRow()], [{ name: "Armando" }]])

		const result = await service.accept({
			token: "valid-token-value",
			firstName: "Maria",
			lastName: "Santos",
			email: "client@firm.ph",
		})

		expect(result.status).toBe("sign_in_required")
		expect(result.message).toContain("Sign in")
		expect(dbMock.transaction).not.toHaveBeenCalled()
		expect(dbMock.update).not.toHaveBeenCalled()
		expect(dbMock.insert).not.toHaveBeenCalled()
		// No lookup of users by the typed email.
		expect(dbMock.select).toHaveBeenCalledTimes(2)
	})

	it("rejects a signed-in caller whose account email differs from the submitted email", async () => {
		mockSelectSequence([[inviteRow()], [{ name: "Armando" }], [{ email: "someone@else.ph" }]])
		await expect(
			service.accept(
				{
					token: "valid-token-value",
					firstName: "Maria",
					lastName: "Santos",
					email: "client@firm.ph",
				},
				signedIn("other-user")
			)
		).rejects.toBeInstanceOf(BadRequestException)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("rejects an ENP accepting a client invite", async () => {
		mockSelectSequence([
			[inviteRow()],
			[{ name: "Armando" }],
			[{ email: "client@firm.ph" }],
			[{ platformRole: "none", enpUserId: "client-user-1" }],
		])
		const attempt = service.accept(
			{
				token: "valid-token-value",
				firstName: "Maria",
				lastName: "Santos",
				email: "client@firm.ph",
			},
			signedIn()
		)
		await expect(attempt).rejects.toBeInstanceOf(ForbiddenException)
		await expect(attempt).rejects.toThrow("This join link is for clients.")
		expect(dbMock.transaction).not.toHaveBeenCalled()
		expect(dbMock.update).not.toHaveBeenCalled()
	})

	it.each(["sub_org_admin", "admin", "super_admin", "maxwell", "secretary"])(
		"H1: a signed-in %s session can't join a firm as a client; the account is unchanged",
		async platformRole => {
			mockSelectSequence([
				[inviteRow()],
				[{ name: "Armando" }],
				[{ email: "client@firm.ph", platformRole }],
			])
			const attempt = service.accept(
				{
					token: "valid-token-value",
					firstName: "Maria",
					lastName: "Santos",
					email: "client@firm.ph",
				},
				signedIn()
			)
			await expect(attempt).rejects.toBeInstanceOf(ForbiddenException)
			await expect(attempt).rejects.toThrow("This join link is for clients.")
			expect(dbMock.transaction).not.toHaveBeenCalled()
			expect(dbMock.update).not.toHaveBeenCalled()
			expect(dbMock.insert).not.toHaveBeenCalled()
		}
	)

	it("H1: attachExistingClientToFirm refuses a staff account even if the caller row looked plain", async () => {
		mockSelectSequence([
			[inviteRow()],
			[{ name: "Armando" }],
			[{ email: "client@firm.ph" }],
			[{ platformRole: "sub_org_admin", enpUserId: null }],
		])
		await expect(
			service.accept(
				{
					token: "valid-token-value",
					firstName: "Maria",
					lastName: "Santos",
					email: "client@firm.ph",
				},
				signedIn()
			)
		).rejects.toThrow("This join link is for clients.")
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("rejects a client who already belongs to another firm", async () => {
		mockSelectSequence([
			[inviteRow()],
			[{ name: "Armando" }],
			[{ email: "client@firm.ph" }],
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
			service.accept(
				{
					token: "valid-token-value",
					firstName: "Maria",
					lastName: "Santos",
					email: "client@firm.ph",
				},
				signedIn()
			)
		).rejects.toBeInstanceOf(BadRequestException)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("L-a: a staff promotion that lands before the join's row lock refuses the join; nothing is written", async () => {
		mockSelectSequence([
			[inviteRow()],
			[{ name: "Armando" }],
			[{ email: "client@firm.ph" }],
			[],
			[{ userId: "client-user-1", subOrgId: "personal-org-1", firmSubOrgId: null }],
		])
		const updated = captureTx(undefined, { platformRole: "sub_org_admin" })
		await expect(
			service.accept(
				{
					token: "valid-token-value",
					firstName: "Maria",
					lastName: "Santos",
					email: "client@firm.ph",
				},
				signedIn()
			)
		).rejects.toThrow(CLIENT_JOIN_ONLY_MESSAGE)
		expect(updated).toEqual([])
	})

	it("LOW: CAS accept fails cleanly when the invite was revoked or used after it was read", async () => {
		mockSelectSequence([
			[inviteRow()],
			[{ name: "Armando" }],
			[{ email: "client@firm.ph" }],
			[],
			[{ userId: "client-user-1", subOrgId: "personal-org-1", firmSubOrgId: null }],
		])
		captureTx([])
		await expect(
			service.accept(
				{
					token: "valid-token-value",
					firstName: "Maria",
					lastName: "Santos",
					email: "client@firm.ph",
				},
				signedIn()
			)
		).rejects.toThrow("This invite link is invalid or has already been used")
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

	const verifiedClient = {
		email: "client@firm.ph",
		emailVerified: true,
		platformRole: "none",
	}

	it("F2: ignores an already-accepted invite (no reuse after the client left)", async () => {
		// The query only returns unaccepted rows; an accepted row slipping through is still ignored.
		mockSelectSequence([
			[],
			[verifiedClient],
			[inviteRow({ acceptedAt: new Date("2026-08-18T00:00:00.000Z") })],
		])

		await service.claimPendingInvitesForUser("client-user-1", "client@firm.ph")

		expect(dbMock.transaction).not.toHaveBeenCalled()
		expect(dbMock.select).toHaveBeenCalledTimes(3)
	})

	it("F2: ignores expired invites", async () => {
		mockSelectSequence([
			[],
			[verifiedClient],
			[inviteRow({ expiresAt: new Date(Date.now() - 1000) })],
		])

		await service.claimPendingInvitesForUser("client-user-1", "client@firm.ph")

		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("ignores revoked invites", async () => {
		mockSelectSequence([[], [verifiedClient], [inviteRow({ revokedAt: new Date() })]])

		await service.claimPendingInvitesForUser("client-user-1", "client@firm.ph")

		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("F2: does not claim by an unproven email", async () => {
		mockSelectSequence([[], [{ ...verifiedClient, emailVerified: false }], [inviteRow()]])

		await service.claimPendingInvitesForUser("client-user-1", "client@firm.ph")

		expect(dbMock.transaction).not.toHaveBeenCalled()
		expect(dbMock.select).toHaveBeenCalledTimes(2)
	})

	it("does not turn staff accounts into firm clients", async () => {
		mockSelectSequence([[], [{ ...verifiedClient, platformRole: "secretary" }]])

		await service.claimPendingInvitesForUser("client-user-1", "client@firm.ph")

		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it.each([["qr"], [null]])(
		"MED1: never auto-claims a %s-source pending invite (QR invites need the emailed link)",
		async source => {
			mockSelectSequence([[], [verifiedClient], [inviteRow({ userId: null, source })]])

			await service.claimPendingInvitesForUser("client-user-1", "client@firm.ph")

			expect(dbMock.transaction).not.toHaveBeenCalled()
			expect(dbMock.select).toHaveBeenCalledTimes(3)
		}
	)

	it("LOW: a sign-in that loses the invite accept CAS to a concurrent accept still succeeds", async () => {
		mockSelectSequence([
			[],
			[verifiedClient],
			[inviteRow({ userId: null, acceptedAt: null, source: "admin" })],
			[{ name: "Maria Santos" }],
			[],
			[{ userId: "client-user-1", firmSubOrgId: null }],
		])
		captureTx([])

		await expect(
			service.claimPendingInvitesForUser("client-user-1", "client@firm.ph")
		).resolves.toBeUndefined()
		expect(dbMock.transaction).toHaveBeenCalledTimes(1)
	})

	it("attaches from a pending invite once the email is proven", async () => {
		mockSelectSequence([
			[],
			[verifiedClient],
			[inviteRow({ userId: null, acceptedAt: null, source: "admin" })],
			[{ name: "Maria Santos" }],
			[],
			[
				{
					userId: "client-user-1",
					firmSubOrgId: null,
				},
			],
		])
		const updated = captureTx()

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

	it("records a pending QR join and emails a one-time confirmation link", async () => {
		mockSelectSequence([[], [], [firmOrg()], []])
		const inserted: Record<string, unknown>[] = []
		dbMock.insert.mockReturnValue({
			values: jest.fn((vals: Record<string, unknown>) => {
				inserted.push(vals)
				return Promise.resolve(undefined)
			}),
		})
		const sendTransactional = jest.fn()
		const qrService = new FirmClientInviteService({ sendTransactional } as never)

		const result = await qrService.accept({
			token: "reusable-join-token-value",
			firstName: "New",
			lastName: "Client",
			email: "new.client@firm.ph",
		})

		expect(result.ok).toBe(true)
		expect(result.status).toBe("check_email")
		expect(result.message).toContain("Armando")
		expect(inserted[0]).toEqual(
			expect.objectContaining({
				subOrgId: "firm-org-1",
				email: "new.client@firm.ph",
				invitedByEnpUserId: null,
			})
		)
		const sentUrl = (sendTransactional.mock.calls[0]?.[2] as { inviteUrl: string }).inviteUrl
		const sentToken = sentUrl.split("/join/firm/")[1]!
		expect(inserted[0]?.tokenHash).toBe(hashFirmClientInviteToken(sentToken))
		expect(sendTransactional).toHaveBeenCalledWith(
			"new.client@firm.ph",
			"firm_client_invite",
			expect.objectContaining({ orgName: "Armando" })
		)
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("F1: an anonymous QR accept with a victim's email never touches their account", async () => {
		mockSelectSequence([[], [], [firmOrg()], []])
		dbMock.insert.mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) })

		const result = await service.accept({
			token: "reusable-join-token-value",
			firstName: "Mallory",
			lastName: "Attacker",
			email: "victim@example.ph",
		})

		expect(result.status).toBe("check_email")
		expect(dbMock.transaction).not.toHaveBeenCalled()
		expect(dbMock.update).not.toHaveBeenCalled()
		// resolve (3) + pending-invite lookup (1); never a users / client_profiles lookup.
		expect(dbMock.select).toHaveBeenCalledTimes(4)
	})

	it("throttles repeat confirmation emails for the same QR join", async () => {
		mockSelectSequence([[], [], [firmOrg()], [inviteRow({ updatedAt: new Date(), source: "qr" })]])
		const sendTransactional = jest.fn()
		const qrService = new FirmClientInviteService({ sendTransactional } as never)

		await qrService.accept({
			token: "reusable-join-token-value",
			firstName: "New",
			lastName: "Client",
			email: "client@firm.ph",
		})

		expect(sendTransactional).not.toHaveBeenCalled()
		expect(dbMock.update).not.toHaveBeenCalled()
	})

	it("MED1: a QR submit never rotates an admin's pending invite for the same email", async () => {
		mockSelectSequence([
			[],
			[],
			[firmOrg()],
			[inviteRow({ updatedAt: new Date(Date.now() - 10 * 60 * 1000), source: "admin" })],
		])
		const sendTransactional = jest.fn()
		const qrService = new FirmClientInviteService({ sendTransactional } as never)

		const result = await qrService.accept({
			token: "reusable-join-token-value",
			firstName: "Mallory",
			lastName: "Attacker",
			email: "client@firm.ph",
		})

		expect(result.status).toBe("check_email")
		expect(dbMock.update).not.toHaveBeenCalled()
		expect(dbMock.insert).not.toHaveBeenCalled()
		expect(sendTransactional).not.toHaveBeenCalled()
	})

	it("MED1: a QR-created invite is stamped source 'qr'", async () => {
		mockSelectSequence([[], [], [firmOrg()], []])
		const inserted: Record<string, unknown>[] = []
		dbMock.insert.mockReturnValue({
			values: jest.fn((vals: Record<string, unknown>) => {
				inserted.push(vals)
				return Promise.resolve(undefined)
			}),
		})
		await service.accept({
			token: "reusable-join-token-value",
			firstName: "New",
			lastName: "Client",
			email: "new.client@firm.ph",
		})
		expect(inserted[0]).toMatchObject({ source: "qr" })
	})

	it("LOW: two QR submits racing the pending unique index give a clean 409", async () => {
		mockSelectSequence([[], [], [firmOrg()], []])
		dbMock.insert.mockReturnValue({
			values: jest.fn(() =>
				Promise.reject(Object.assign(new Error("duplicate key"), { code: "23505" }))
			),
		})
		const sendTransactional = jest.fn()
		const qrService = new FirmClientInviteService({ sendTransactional } as never)
		const attempt = qrService.accept({
			token: "reusable-join-token-value",
			firstName: "New",
			lastName: "Client",
			email: "new.client@firm.ph",
		})
		await expect(attempt).rejects.toBeInstanceOf(ConflictException)
		expect(sendTransactional).not.toHaveBeenCalled()
	})

	it("attributes a QR join to the ENP who owns the token", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-org-1")
		mockSelectSequence([[], [{ userId: "enp-1", subOrgId: "firm-org-1" }], [firmOrg()], []])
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

	it("reassigns a signed-in client when their previous firm was deleted", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-org-1")
		mockSelectSequence([
			[],
			[{ userId: "enp-1", subOrgId: "firm-org-1" }],
			[firmOrg()],
			[{ email: "mavismontesor@gmail.com" }],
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
		const updated = captureTx()

		const result = await service.accept(
			{
				token: "enp-join-token-value",
				firstName: "Mavis",
				lastName: "Montesor",
				email: "mavismontesor@gmail.com",
			},
			signedIn()
		)

		expect(result.status).toBe("joined")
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
			adminSubOrgIds: ["firm-org-1"],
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
