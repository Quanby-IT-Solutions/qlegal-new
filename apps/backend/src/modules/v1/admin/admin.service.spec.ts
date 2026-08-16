import {
	auditEvents,
	doconchainSubOrgCredentials,
	doconchainSubOrgInvites,
	subOrgs,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { encryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
import { sha256Hex } from "@/common/security/invite-token"
import { env } from "@/config/env.config"
import { AdminService } from "@/modules/v1/admin/admin.service"

jest.mock("@/config/env.config", () => ({
	env: {
		DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
	},
	publicAppUrl: () => "https://app.example.com",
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
	},
}))

const DATA_KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
const mutableEnv = env as { DATA_ENCRYPTION_KEY: string | undefined }

const dbMock = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
}

function createService(dc: Partial<DoconchainAdapterMock> = {}): AdminService {
	const adapter = {
		fetchSubOrganizations: jest.fn(),
		fetchSubOrganizationTypes: jest.fn(),
		fetchParentOrganizationOverview: jest.fn(),
		createSubOrganization: jest.fn(),
		...dc,
	}
	return new AdminService(
		{} as never,
		{} as never,
		{} as never,
		adapter as never,
		{} as never,
		{} as never,
		{} as never
	)
}

type DoconchainAdapterMock = {
	fetchSubOrganizations: jest.Mock
	fetchSubOrganizationTypes: jest.Mock
	fetchParentOrganizationOverview: jest.Mock
	createSubOrganization: jest.Mock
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

function mockSelectWhereRows(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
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

		const result = await service.createDoconchainSubOrg(
			{
				name: "DocOnChain Sub Org",
				address: "Makati",
				subOrganizationTypeName: "Firm",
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

describe("AdminService ATH-10 DocOnChain invites", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("stores only a SHA-256 token digest with expiry and returns plaintext once", async () => {
		const service = createService()
		mockSelectWhereLimitRows([])

		const firmValues = jest.fn().mockReturnValue({
			returning: jest.fn().mockResolvedValue([{ id: "firm-1" }]),
		})
		const inviteValues = jest.fn().mockImplementation((value: Record<string, unknown>) => ({
			returning: jest.fn().mockResolvedValue([
				{
					id: "invite-1",
					...value,
					createdAt: value.createdAt,
				},
			]),
		}))
		const auditValues = jest.fn().mockResolvedValue(undefined)
		dbMock.insert.mockImplementation((table: unknown) => {
			if (table === subOrgs) return { values: firmValues }
			if (table === doconchainSubOrgInvites) return { values: inviteValues }
			if (table === auditEvents) return { values: auditValues }
			throw new Error("Unexpected insert")
		})

		const result = await service.ensureDoconchainSubOrgInvite(
			{
				subOrganizationUuid: "dc-uuid-1",
				doconchainOrganizationId: "dc-org-1",
				name: "Example Firm",
			},
			"admin-1"
		)

		const persisted = inviteValues.mock.calls[0]?.[0] as Record<string, unknown>
		expect(persisted).not.toHaveProperty("token")
		expect(persisted.tokenHash).toBe(sha256Hex(result.token))
		expect(persisted.expiresAt).toBeInstanceOf(Date)
		expect(persisted.consumedAt).toBeNull()
		expect(result.inviteUrl).toBe(`https://app.example.com/join/dc/${result.token}`)
		expect(result.expiresAt).toBe((persisted.expiresAt as Date).toISOString())
		expect(JSON.stringify(persisted)).not.toContain(result.token)
	})
})
