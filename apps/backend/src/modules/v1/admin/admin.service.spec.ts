import { BadRequestException, ForbiddenException } from "@nestjs/common"

import { auditEvents, doconchainSubOrgCredentials } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { encryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"
import { AdminService } from "@/modules/v1/admin/admin.service"

jest.mock("@/config/env.config", () => ({
	env: {
		DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
		DOCONCHAIN_ORGANIZATION_ID: "parent-org-1",
	},
	publicAppUrl: () => "https://app.test",
	doconchainOrgEmailFallback: () => null,
}))

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(_code: string, options?: { message?: string }) {
			super(options?.message)
		}
	},
}))

jest.mock("@repo/contracts", () => ({
	CHATBOT_FEATURED_QUESTION_LIMIT: 6,
	labelForCancelReasonCode: jest.fn(),
	resolveCancelReasonCodeFromStored: jest.fn(),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

const DATA_KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="

const dbMock = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	transaction: jest.Mock
}

const emailMock = {
	sendTransactional: jest.fn().mockResolvedValue(undefined),
}

function createService(
	dc: Partial<DoconchainAdapterMock> = {},
	invites: Partial<DoconchainInviteMock> = {}
): AdminService {
	const adapter = {
		fetchSubOrganizations: jest.fn(),
		fetchSubOrganizationTypes: jest.fn(),
		fetchParentOrganizationOverview: jest.fn(),
		createSubOrganization: jest.fn(),
		fetchSubOrganizationMembers: jest.fn(),
		moveOrganizationMember: jest.fn(),
		...dc,
	}
	return new AdminService(
		{} as never,
		{} as never,
		{} as never,
		adapter as never,
		{} as never,
		{} as never,
		{} as never,
		emailMock as never,
		{
			attachExistingEnpByEmail: jest.fn(),
			detachExistingEnpByEmail: jest.fn(),
			...invites,
		} as never
	)
}

type DoconchainInviteMock = {
	attachExistingEnpByEmail: jest.Mock
	detachExistingEnpByEmail: jest.Mock
}

type DoconchainAdapterMock = {
	fetchSubOrganizations: jest.Mock
	fetchSubOrganizationTypes: jest.Mock
	fetchParentOrganizationOverview: jest.Mock
	createSubOrganization: jest.Mock
	fetchSubOrganizationMembers: jest.Mock
	moveOrganizationMember: jest.Mock
}

type DoconchainSubOrganization = {
	id: string
	uuid: string
	name: string
	address: string | null
	type: string | null
	status: string | null
	photoUrl: string | null
	totalCredits: number | null
	remainingCredits: number | null
	createdAt: string | null
	updatedAt: string | null
	clientKey?: string | null
	clientSecret?: string | null
}

function doconchainOrg(
	overrides: Partial<DoconchainSubOrganization> = {}
): DoconchainSubOrganization {
	return {
		id: "dc-sub-1",
		uuid: "dc-sub-uuid-1",
		name: "DocOnChain Sub Org",
		address: "Makati",
		type: "Firm",
		status: "active",
		photoUrl: null,
		totalCredits: 10,
		remainingCredits: 8,
		createdAt: "2026-08-13T00:00:00.000Z",
		updatedAt: "2026-08-13T00:00:00.000Z",
		clientKey: "client-key-1",
		clientSecret: null,
		...overrides,
	}
}

function storedCredential(overrides: Record<string, unknown> = {}) {
	return {
		subOrganizationUuid: "dc-sub-uuid-1",
		doconchainOrganizationId: "dc-sub-1",
		name: "DocOnChain Sub Org",
		clientKey: "client-key-1",
		clientSecretEncrypted: encryptEnvelopeString("secret-value-1234", DATA_KEY),
		clientSecretLast4: "1234",
		createdAt: new Date("2026-08-13T00:00:00.000Z"),
		updatedAt: new Date("2026-08-13T00:00:00.000Z"),
		...overrides,
	}
}

function mockCredentialInsert(returningRow = storedCredential()) {
	const returning = jest.fn().mockResolvedValue([returningRow])
	const onConflictDoUpdate = jest.fn().mockReturnValue({ returning })
	const credentialValues = jest.fn().mockReturnValue({ onConflictDoUpdate })
	const auditValues = jest.fn().mockResolvedValue(undefined)

	dbMock.insert.mockImplementation((table: unknown) => {
		if (table === doconchainSubOrgCredentials) return { values: credentialValues }
		if (table === auditEvents) return { values: auditValues }
		return { values: jest.fn().mockResolvedValue(undefined) }
	})

	return { auditValues, credentialValues, onConflictDoUpdate, returning }
}

function mockAuditInsert() {
	const auditValues = jest.fn().mockResolvedValue(undefined)
	dbMock.insert.mockReturnValue({ values: auditValues })
	return { auditValues }
}

function mockSelectChain(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const chain: { where: jest.Mock; innerJoin: jest.Mock } = {
		where,
		innerJoin: jest.fn(),
	}
	chain.innerJoin.mockReturnValue(chain)
	const from = jest.fn().mockReturnValue(chain)
	return { from, where, chain }
}

function mockSelectWhereRows(rows: unknown[]) {
	const { from, where } = mockSelectChain(rows)
	dbMock.select.mockReturnValue({ from })
	return { from, where }
}

function mockSelectWhereLimitRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	dbMock.select.mockReturnValue({ from })
	return { from, limit, where }
}

function mockProvisionTransaction(firmId = "firm-org-1") {
	const inserted: Record<string, unknown>[] = []
	const tx = {
		insert: jest.fn().mockReturnValue({
			values: jest.fn((vals: Record<string, unknown>) => {
				inserted.push(vals)
				return Object.assign(Promise.resolve(undefined), {
					returning: jest.fn().mockResolvedValue([{ id: firmId }]),
				})
			}),
		}),
		select: jest.fn().mockReturnValue({
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					limit: jest.fn().mockResolvedValue([]),
				}),
			}),
		}),
		update: jest.fn().mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockResolvedValue(undefined),
			}),
		}),
	}
	dbMock.transaction.mockImplementation(async (cb: (t: typeof tx) => unknown) => cb(tx))
	return { tx, inserted }
}

const tenantCtx = {
	userId: "sub-admin-1",
	sessionId: "sess-1",
	role: "sub_org_admin" as const,
	subOrgIds: ["firm-org-1"],
	complianceAuditAccess: false,
}

describe("AdminService DocOnChain sub-org secrets", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("persists returned client secrets encrypted and returns only a masked secret", async () => {
		const rawSecret = "secret-value-1234"
		const service = createService({
			createSubOrganization: jest
				.fn()
				.mockResolvedValue(doconchainOrg({ clientSecret: rawSecret })),
		})
		const { auditValues, credentialValues } = mockCredentialInsert()
		mockSelectWhereLimitRows([])
		const { inserted } = mockProvisionTransaction()

		const result = await service.createDoconchainSubOrg(
			{
				name: "DocOnChain Sub Org",
				address: "Makati",
				subOrganizationTypeName: "Firm",
				adminName: "Maria Santos",
				adminEmail: "maria@firm.ph",
			},
			"admin-user-1"
		)

		const persisted = credentialValues.mock.calls[0]?.[0] as {
			clientSecretEncrypted: string
			clientSecretLast4: string
		}
		expect(isEnvelopeEncrypted(persisted.clientSecretEncrypted)).toBe(true)
		expect(persisted.clientSecretEncrypted).not.toContain(rawSecret)
		expect(persisted.clientSecretLast4).toBe("1234")
		expect(result).toMatchObject({
			id: "dc-sub-1",
			clientId: "client-key-1",
			clientSecretMasked: "...1234",
			hasClientSecret: true,
		})
		expect(result).not.toHaveProperty("clientSecret")
		expect(JSON.stringify(auditValues.mock.calls[0]?.[0])).not.toContain(rawSecret)
		expect(result).toMatchObject({
			inviteEmail: "maria@firm.ph",
			qlegalSubOrgId: "firm-org-1",
			adminName: "Maria Santos",
			adminEmail: "maria@firm.ph",
			adminInvitePending: true,
		})
		expect(inserted).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					email: "maria@firm.ph",
					name: "Maria Santos",
					platformRole: "sub_org_admin",
				}),
				expect.objectContaining({ kind: "firm", name: "DocOnChain Sub Org" }),
				expect.objectContaining({
					email: "maria@firm.ph",
					subOrgId: "firm-org-1",
					tokenHash: expect.any(String),
				}),
			])
		)
		expect(emailMock.sendTransactional).toHaveBeenCalledWith(
			"maria@firm.ph",
			"sub_org_admin_invite",
			expect.objectContaining({
				name: "Maria Santos",
				orgName: "DocOnChain Sub Org",
				inviteUrl: expect.stringContaining("/join/sub-org-admin/"),
			})
		)
	})

	it("returns masked stored secrets when listing DocOnChain sub-orgs", async () => {
		const service = createService({
			fetchSubOrganizations: jest.fn().mockResolvedValue([doconchainOrg()]),
		})
		mockSelectWhereRows([storedCredential()])

		const result = await service.listDoconchainSubOrgs()

		expect(result).toEqual([
			expect.objectContaining({
				id: "dc-sub-1",
				clientId: "client-key-1",
				clientSecretMasked: "...1234",
				hasClientSecret: true,
			}),
		])
		expect(result[0]).not.toHaveProperty("clientSecret")
	})

	it("migrates legacy plaintext stored secrets during masked list reads", async () => {
		const service = createService({
			fetchSubOrganizations: jest.fn().mockResolvedValue([doconchainOrg()]),
		})
		mockSelectWhereRows([
			storedCredential({
				clientSecretEncrypted: "legacy-secret-9876",
				clientSecretLast4: null,
			}),
		])
		const updateWhere = jest.fn().mockResolvedValue(undefined)
		const updateSet = jest.fn().mockReturnValue({ where: updateWhere })
		dbMock.update.mockReturnValue({ set: updateSet })

		const result = await service.listDoconchainSubOrgs()

		const patch = updateSet.mock.calls[0]?.[0] as {
			clientSecretEncrypted: string
			clientSecretLast4: string
		}
		expect(result[0]).toMatchObject({
			clientSecretMasked: "...9876",
			hasClientSecret: true,
		})
		expect(result[0]).not.toHaveProperty("clientSecret")
		expect(isEnvelopeEncrypted(patch.clientSecretEncrypted)).toBe(true)
		expect(patch.clientSecretEncrypted).not.toContain("legacy-secret-9876")
		expect(patch.clientSecretLast4).toBe("9876")
	})

	it("lists DocOnChain sub-orgs when DATA_ENCRYPTION_KEY is missing", async () => {
		const mutableEnv = env as { DATA_ENCRYPTION_KEY: string | undefined }
		const previous = mutableEnv.DATA_ENCRYPTION_KEY
		mutableEnv.DATA_ENCRYPTION_KEY = undefined
		try {
			const service = createService({
				fetchSubOrganizations: jest.fn().mockResolvedValue([doconchainOrg()]),
			})
			mockSelectWhereRows([
				storedCredential({
					clientSecretEncrypted: "legacy-secret-9876",
					clientSecretLast4: null,
				}),
			])

			const result = await service.listDoconchainSubOrgs()

			expect(result[0]).toMatchObject({
				clientSecretMasked: "...9876",
				hasClientSecret: true,
			})
			expect(result[0]).not.toHaveProperty("clientSecret")
			expect(dbMock.update).not.toHaveBeenCalled()
		} finally {
			mutableEnv.DATA_ENCRYPTION_KEY = previous
		}
	})

	it("returns DocOnChain sub-orgs when stored credential lookup fails", async () => {
		const service = createService({
			fetchSubOrganizations: jest.fn().mockResolvedValue([doconchainOrg()]),
		})
		dbMock.select.mockImplementation(() => {
			throw new Error("db down")
		})

		const result = await service.listDoconchainSubOrgs()

		expect(result).toEqual([
			expect.objectContaining({
				id: "dc-sub-1",
				name: "DocOnChain Sub Org",
			}),
		])
		expect(result[0]).not.toHaveProperty("clientSecret")
	})

	it("includes the linked sub-org admin when listing DocOnChain orgs", async () => {
		const service = createService({
			fetchSubOrganizations: jest.fn().mockResolvedValue([doconchainOrg()]),
		})
		const credentials = mockSelectChain([storedCredential()])
		const links = mockSelectChain([{ uuid: "dc-sub-uuid-1", qlegalSubOrgId: "firm-org-1" }])
		const invites = mockSelectChain([
			{
				subOrgId: "firm-org-1",
				userId: "admin-user-1",
				name: "Maria Santos",
				email: "maria@firm.ph",
				acceptedAt: null,
				platformRole: "sub_org_admin",
			},
		])
		const owners = mockSelectChain([])
		dbMock.select
			.mockReturnValueOnce({ from: credentials.from })
			.mockReturnValueOnce({ from: links.from })
			.mockReturnValueOnce({ from: invites.from })
			.mockReturnValueOnce({ from: owners.from })
			.mockReturnValueOnce({ from: mockSelectChain([]).from })

		const result = await service.listDoconchainSubOrgs()

		expect(result[0]).toMatchObject({
			uuid: "dc-sub-uuid-1",
			adminUserId: "admin-user-1",
			adminName: "Maria Santos",
			adminEmail: "maria@firm.ph",
			adminInvitePending: true,
		})
	})

	it("does not mark invite pending when the sub-org admin already has a login account", async () => {
		const service = createService({
			fetchSubOrganizations: jest.fn().mockResolvedValue([doconchainOrg()]),
		})
		const credentials = mockSelectChain([storedCredential()])
		const links = mockSelectChain([{ uuid: "dc-sub-uuid-1", qlegalSubOrgId: "firm-org-1" }])
		const invites = mockSelectChain([
			{
				subOrgId: "firm-org-1",
				userId: "admin-user-1",
				name: "Clarence",
				email: "vegaclarence77@gmail.com",
				acceptedAt: null,
				platformRole: "sub_org_admin",
			},
		])
		const owners = mockSelectChain([])
		const logins = mockSelectChain([{ userId: "admin-user-1" }])
		dbMock.select
			.mockReturnValueOnce({ from: credentials.from })
			.mockReturnValueOnce({ from: links.from })
			.mockReturnValueOnce({ from: invites.from })
			.mockReturnValueOnce({ from: owners.from })
			.mockReturnValueOnce({ from: logins.from })

		const result = await service.listDoconchainSubOrgs()

		expect(result[0]).toMatchObject({
			adminEmail: "vegaclarence77@gmail.com",
			adminInvitePending: false,
		})
	})

	it("reveals a stored secret server-side and audits the real target id", async () => {
		const service = createService()
		mockSelectWhereLimitRows([storedCredential()])
		const { auditValues } = mockAuditInsert()

		const result = await service.revealDoconchainSubOrgSecret(
			{ id: "dc-sub-uuid-1" },
			"super-admin-1"
		)

		expect(result).toEqual({
			id: "dc-sub-uuid-1",
			clientId: "client-key-1",
			clientSecret: "secret-value-1234",
		})
		expect(auditValues).toHaveBeenCalledWith(
			expect.objectContaining({
				actorUserId: "super-admin-1",
				eventType: "admin_doconchain_sub_org_secret_revealed",
				targetTable: "doconchain_sub_org_credentials",
				targetId: "dc-sub-uuid-1",
			})
		)
	})

	it("migrates a legacy plaintext credential value to an encrypted envelope on reveal", async () => {
		const service = createService()
		mockSelectWhereLimitRows([
			storedCredential({
				clientSecretEncrypted: "legacy-secret-9876",
				clientSecretLast4: null,
			}),
		])
		mockAuditInsert()
		const updateWhere = jest.fn().mockResolvedValue(undefined)
		const updateSet = jest.fn().mockReturnValue({ where: updateWhere })
		dbMock.update.mockReturnValue({ set: updateSet })

		const result = await service.revealDoconchainSubOrgSecret(
			{ id: "dc-sub-uuid-1" },
			"super-admin-1"
		)

		const patch = updateSet.mock.calls[0]?.[0] as {
			clientSecretEncrypted: string
			clientSecretLast4: string
		}
		expect(result.clientSecret).toBe("legacy-secret-9876")
		expect(isEnvelopeEncrypted(patch.clientSecretEncrypted)).toBe(true)
		expect(patch.clientSecretEncrypted).not.toContain("legacy-secret-9876")
		expect(patch.clientSecretLast4).toBe("9876")
	})
})

describe("AdminService sub-org admin provisioning", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		emailMock.sendTransactional.mockResolvedValue(undefined)
	})

	it("rejects create when the admin email already exists", async () => {
		const createSubOrganization = jest.fn()
		const service = createService({ createSubOrganization })
		mockSelectWhereLimitRows([{ id: "existing-user" }])

		await expect(
			service.createDoconchainSubOrg(
				{
					name: "DocOnChain Sub Org",
					address: "Makati",
					subOrganizationTypeName: "Firm",
					adminName: "Maria Santos",
					adminEmail: "maria@firm.ph",
				},
				"admin-user-1"
			)
		).rejects.toBeInstanceOf(BadRequestException)
		expect(createSubOrganization).not.toHaveBeenCalled()
		expect(emailMock.sendTransactional).not.toHaveBeenCalled()
	})

	it("lists only DocOnChain orgs linked to the tenant sub-org", async () => {
		const mine = doconchainOrg()
		const other = doconchainOrg({
			id: "dc-sub-2",
			uuid: "dc-sub-uuid-2",
			name: "Other Org",
		})
		const service = createService({
			fetchSubOrganizations: jest.fn().mockResolvedValue([mine, other]),
		})
		const rest = mockSelectChain([])
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockResolvedValue([{ uuid: "dc-sub-uuid-1" }]),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockResolvedValue([storedCredential()]),
				}),
			})
			.mockReturnValue({ from: rest.from })

		const result = await service.listDoconchainSubOrgs(tenantCtx)

		expect(result).toHaveLength(1)
		expect(result[0]).toMatchObject({ uuid: "dc-sub-uuid-1", name: "DocOnChain Sub Org" })
	})

	it("forbids tenant admins from reading another org's members", async () => {
		const service = createService({
			fetchSubOrganizationMembers: jest.fn(),
		})
		mockSelectWhereLimitRows([])

		await expect(
			service.listDoconchainSubOrgMembers("other-org-uuid", tenantCtx)
		).rejects.toBeInstanceOf(ForbiddenException)
	})

	it("allows tenant admins to list members of their own org", async () => {
		const fetchSubOrganizationMembers = jest
			.fn()
			.mockResolvedValue([{ id: "m1", email: "enp@firm.ph", role: "Member" }])
		const service = createService({ fetchSubOrganizationMembers })
		mockSelectWhereLimitRows([{ id: "invite-1" }])

		const result = await service.listDoconchainSubOrgMembers("dc-sub-uuid-1", tenantCtx)

		expect(fetchSubOrganizationMembers).toHaveBeenCalledWith("dc-sub-uuid-1")
		expect(result).toEqual([
			{ id: "m1", email: "enp@firm.ph", role: "Member", qlegalMember: false },
		])
	})

	it("returns no users when a tenant admin has no sub-orgs", async () => {
		const service = createService()
		const result = await service.listUsers({ ...tenantCtx, subOrgIds: [] })
		expect(result).toEqual([])
		expect(dbMock.select).not.toHaveBeenCalled()
	})

	it("detaches the QLegal ENP from the firm after returning them to the parent org", async () => {
		const moveOrganizationMember = jest.fn().mockResolvedValue({})
		const detachExistingEnpByEmail = jest.fn().mockResolvedValue(true)
		const service = createService(
			{
				fetchSubOrganizationMembers: jest
					.fn()
					.mockResolvedValue([
						{ id: "m-enp", email: "vega.clarence.09@gmail.com", role: "Member" },
					]),
				moveOrganizationMember,
			},
			{ detachExistingEnpByEmail }
		)
		mockSelectWhereLimitRows([{ qlegalSubOrgId: "firm-org-1" }])
		mockAuditInsert()

		await service.deleteDoconchainSubOrgMember(
			{ subOrganizationUuid: "dc-sub-uuid-1", subOrgMemberId: "m-enp" },
			"admin-user-1"
		)

		expect(moveOrganizationMember).toHaveBeenCalledWith({
			memberId: "m-enp",
			organizationId: "parent-org-1",
			role: "Member",
		})
		expect(detachExistingEnpByEmail).toHaveBeenCalledWith(
			"vega.clarence.09@gmail.com",
			"firm-org-1"
		)
	})

	it("detaches a leftover QLegal ENP who is no longer in the DocOnChain roster", async () => {
		const moveOrganizationMember = jest.fn()
		const detachExistingEnpByEmail = jest.fn().mockResolvedValue(true)
		const service = createService(
			{
				fetchSubOrganizationMembers: jest.fn().mockResolvedValue([]),
				moveOrganizationMember,
			},
			{ detachExistingEnpByEmail }
		)
		mockSelectWhereLimitRows([{ qlegalSubOrgId: "firm-org-1" }])
		mockAuditInsert()

		await service.deleteDoconchainSubOrgMember(
			{
				subOrganizationUuid: "dc-sub-uuid-1",
				subOrgMemberId: "qlegal:vega.clarence.09@gmail.com",
			},
			"admin-user-1"
		)

		expect(moveOrganizationMember).not.toHaveBeenCalled()
		expect(detachExistingEnpByEmail).toHaveBeenCalledWith(
			"vega.clarence.09@gmail.com",
			"firm-org-1"
		)
	})
})
