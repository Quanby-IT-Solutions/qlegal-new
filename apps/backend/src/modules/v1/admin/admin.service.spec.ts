import { BadRequestException, ConflictException, ForbiddenException, Logger } from "@nestjs/common"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { PgDialect } from "drizzle-orm/pg-core"

import type { AdminUser } from "@repo/contracts"
import {
	accounts,
	auditEvents,
	doconchainSubOrgCredentials,
	secretarySubOrgMemberships,
	tickets,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { encryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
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
	TicketCategoryMetadata: {
		auth: { code: "AUTH", label: "Authentication" },
		appointment: { code: "APPT", label: "Appointment" },
		document: { code: "DOC", label: "Document" },
		payment: { code: "PAY", label: "Payment" },
		kyc: { code: "KYC", label: "KYC" },
		technical: { code: "TECH", label: "Technical" },
		account: { code: "ACCT", label: "Account" },
		messaging: { code: "MSG", label: "Messaging" },
		legal: { code: "LEGAL", label: "Legal" },
		other: { code: "OTHER", label: "Other" },
	},
	formatTicketCode: (category: string, id: number) =>
		`${category === "payment" ? "PAY" : category.toUpperCase()}-${id}-TICKET`,
	labelForCancelReasonCode: jest.fn(),
	resolveCancelReasonCodeFromStored: jest.fn(),
}))

jest.mock("better-auth/crypto", () => ({
	hashPassword: jest.fn().mockResolvedValue("hashed-secretary-password"),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		execute: jest.fn(),
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
		transaction: jest.fn(),
	},
}))

const DATA_KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="

describe("AdminService global capability writes", () => {
	const source = readFileSync(join(__dirname, "admin.service.ts"), "utf8")

	it("projects KYC bypass changes to the global identity status table", () => {
		const start = source.indexOf("async setUserKycBypass(")
		const end = source.indexOf("async promoteUserToEnp(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toContain("globalProfileIdentityStatuses")
		expect(method).toContain("updated.globalProfileId")
		expect(method).toMatch(/kycBypass: enabled/)
		expect(method).toMatch(/livenessBypass: false/)
		expect(method).not.toMatch(/livenessBypass: enabled/)
		expect(method).toMatch(/onConflictDoUpdate/)
	})
})

const dbMock = db as unknown as {
	execute: jest.Mock
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	delete: jest.Mock
	transaction: jest.Mock
}

const dialect = new PgDialect()

const { hashPassword } = jest.requireMock("better-auth/crypto") as {
	hashPassword: jest.Mock
}

const emailMock = {
	sendTransactional: jest.fn().mockResolvedValue(undefined),
}

function createService(
	dc: Partial<DoconchainAdapterMock> = {},
	invites: Partial<DoconchainInviteMock> = {}
): AdminService {
	const adapter = {
		fetchSubOrganizations: jest.fn().mockResolvedValue([]),
		fetchSubOrganizationTypes: jest.fn(),
		fetchParentOrganizationOverview: jest.fn(),
		createSubOrganization: jest.fn(),
		deleteSubOrganization: jest.fn().mockResolvedValue({ message: "ok" }),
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
			assertEmailEligibleForEnpOrgInvite: jest.fn().mockResolvedValue(undefined),
			attachExistingEnpByEmail: jest.fn(),
			detachExistingEnpByEmail: jest.fn(),
			isEnpEmailOnFirm: jest.fn().mockResolvedValue(false),
			...invites,
		} as never,
		{} as never
	)
}

type DoconchainInviteMock = {
	assertEmailEligibleForEnpOrgInvite: jest.Mock
	attachExistingEnpByEmail: jest.Mock
	detachExistingEnpByEmail: jest.Mock
	isEnpEmailOnFirm: jest.Mock
}

type DoconchainAdapterMock = {
	fetchSubOrganizations: jest.Mock
	fetchSubOrganizationTypes: jest.Mock
	fetchParentOrganizationOverview: jest.Mock
	createSubOrganization: jest.Mock
	deleteSubOrganization: jest.Mock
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

function mockUpdateReturningRows(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ returning })
	const set = jest.fn().mockReturnValue({ where })
	dbMock.update.mockReturnValue({ set })
	return { returning, set, where }
}

function mockTicketStatusTransaction(
	rows: unknown[],
	auditValues = jest.fn().mockResolvedValue(undefined)
) {
	const returning = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ returning })
	const set = jest.fn().mockReturnValue({ where })
	const tx = {
		update: jest.fn().mockReturnValue({ set }),
		insert: jest.fn().mockReturnValue({ values: auditValues }),
	}
	dbMock.transaction.mockImplementation(async callback => callback(tx))
	return { auditValues, returning, set, tx, where }
}

function mockSelectChain(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const groupBy = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockImplementation(() => ({
		limit,
		groupBy,
		then: (resolve: (value: unknown) => void, reject: (reason?: unknown) => void) =>
			Promise.resolve(rows).then(resolve, reject),
	}))
	const chain: { where: jest.Mock; innerJoin: jest.Mock; leftJoin: jest.Mock; limit: jest.Mock } = {
		where,
		innerJoin: jest.fn(),
		leftJoin: jest.fn(),
		limit,
	}
	chain.innerJoin.mockReturnValue(chain)
	chain.leftJoin.mockReturnValue(chain)
	const from = jest.fn().mockReturnValue(chain)
	return { from, where, chain, limit }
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

function mockSelectWhereOrderRows(rows: unknown[]) {
	const orderBy = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ orderBy })
	const from = jest.fn().mockReturnValue({ where })
	dbMock.select.mockReturnValue({ from })
	return { from, orderBy, where }
}

function selectJoinedWhereRows(rows: unknown[]) {
	const chain = {
		leftJoin: jest.fn(),
		where: jest.fn().mockResolvedValue(rows),
	}
	chain.leftJoin.mockReturnValue(chain)
	return { from: jest.fn().mockReturnValue(chain) }
}

function selectJoinedPagedRows(rows: unknown[]) {
	const offset = jest.fn().mockResolvedValue(rows)
	const limit = jest.fn().mockReturnValue({ offset })
	const orderBy = jest.fn().mockReturnValue({ limit })
	const afterWhere = { orderBy }
	const chain = {
		leftJoin: jest.fn(),
		where: jest.fn().mockReturnValue(afterWhere),
	}
	chain.leftJoin.mockReturnValue(chain)
	return { from: jest.fn().mockReturnValue(chain), offset, limit, orderBy }
}

type SecretaryService = AdminService & {
	listSecretaries: (ctx?: typeof tenantCtx | null) => Promise<Array<Record<string, unknown>>>
	createSecretary: (
		input: { name: string; email: string },
		actorUserId: string,
		ctx?: typeof tenantCtx | null
	) => Promise<Record<string, unknown>>
	deactivateSecretary: (
		secretaryUserId: string,
		actorUserId: string,
		ctx?: typeof tenantCtx | null
	) => Promise<{ ok: true }>
}

function secretaryService(service: AdminService): SecretaryService {
	return service as SecretaryService
}

function userRow(overrides: Partial<typeof users.$inferSelect> = {}): typeof users.$inferSelect {
	const now = new Date("2026-08-17T00:00:00.000Z")
	return {
		id: "user-1",
		name: "User One",
		email: "user@example.com",
		emailVerified: true,
		image: null,
		globalProfileId: null,
		platformRole: "none",
		complianceAuditAccess: false,
		termsAcceptedAt: null,
		emailMfaEnabled: false,
		deletedAt: null,
		createdAt: now,
		updatedAt: now,
		...overrides,
	}
}

function ticketRow(
	overrides: Partial<typeof tickets.$inferSelect> = {}
): typeof tickets.$inferSelect {
	const now = new Date("2026-08-17T00:00:00.000Z")
	return {
		id: 42,
		name: "Maria Santos",
		email: "maria@example.com",
		subject: "Billing concern",
		priority: "medium",
		concern: "I need help with billing.",
		status: "open",
		category: "payment",
		authorId: "client-1",
		firstViewedAt: null,
		firstViewedByUserId: null,
		createdAt: now,
		updatedAt: now,
		...overrides,
	}
}

function objectGraphContainsReference(
	value: unknown,
	target: unknown,
	seen = new Set<unknown>()
): boolean {
	if (value === target) return true
	if (!value || typeof value !== "object") return false
	if (seen.has(value)) return false
	seen.add(value)

	for (const key of Reflect.ownKeys(value)) {
		if (objectGraphContainsReference((value as Record<PropertyKey, unknown>)[key], target, seen)) {
			return true
		}
	}

	return false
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
	activeContext: "personal" as const,
	activeSubOrgId: null,
	availableContexts: { personal: true, firm: null },
}

const subOrgAdminCtx = {
	userId: "sub-org-admin-1",
	sessionId: "session-1",
	role: "sub_org_admin",
	subOrgIds: ["firm-sub-org-1"],
	complianceAuditAccess: false,
	activeContext: "personal" as const,
	activeSubOrgId: null,
	availableContexts: { personal: true, firm: null },
} satisfies QlegalSessionContext

describe("AdminService DocOnChain sub-org secrets", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		// clearAllMocks keeps unconsumed mockReturnValueOnce queues, which leak into later tests.
		for (const fn of Object.values(dbMock)) fn.mockReset()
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
					kind: "firm",
					name: "DocOnChain Sub Org",
					ownerId: "admin-user-1",
				}),
				expect.objectContaining({
					email: "maria@firm.ph",
					adminName: "Maria Santos",
					subOrgId: "firm-org-1",
					userId: null,
					tokenHash: expect.any(String),
				}),
			])
		)
		expect(inserted).not.toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					platformRole: "sub_org_admin",
				}),
			])
		)
		expect(emailMock.sendTransactional).toHaveBeenCalledWith(
			"maria@firm.ph",
			"sub_org_admin_invite",
			expect.objectContaining({
				name: "Maria Santos",
				orgName: "DocOnChain Sub Org",
				registerUrl: expect.stringContaining("/register?email="),
				inviteUrl: expect.stringContaining("/join/sub-org-admin/"),
			})
		)
	})

	it("persists credentials using the numeric org id when DocOnChain omits uuid", async () => {
		const rawSecret = "secret-value-1234"
		const service = createService({
			createSubOrganization: jest.fn().mockResolvedValue(
				doconchainOrg({
					uuid: "",
					id: "dc-sub-1",
					clientSecret: rawSecret,
				})
			),
		})
		const { credentialValues } = mockCredentialInsert(
			storedCredential({ subOrganizationUuid: "dc-sub-1" })
		)
		mockSelectWhereLimitRows([])
		mockProvisionTransaction()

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

		expect(credentialValues.mock.calls[0]?.[0]).toEqual(
			expect.objectContaining({
				subOrganizationUuid: "dc-sub-1",
				doconchainOrganizationId: "dc-sub-1",
				clientKey: "client-key-1",
			})
		)
		expect(result).toMatchObject({
			hasClientSecret: true,
			hasCredentials: true,
		})
	})

	it("cancels create when DocOnChain does not return a client secret", async () => {
		const deleteSubOrganization = jest.fn().mockResolvedValue({ message: "ok" })
		const service = createService({
			createSubOrganization: jest.fn().mockResolvedValue(doconchainOrg({ clientSecret: null })),
			deleteSubOrganization,
		})
		mockSelectWhereLimitRows([])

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
		expect(deleteSubOrganization).toHaveBeenCalledWith("dc-sub-uuid-1")
		expect(dbMock.transaction).not.toHaveBeenCalled()
		expect(emailMock.sendTransactional).not.toHaveBeenCalled()
	})

	it("surfaces a DocOnChain credentials error as a bad request", async () => {
		const createSubOrganization = jest
			.fn()
			.mockRejectedValue(
				new Error(
					"DocOnChain did not return a client key and client secret for this sub-organization. Creation was cancelled."
				)
			)
		const service = createService({ createSubOrganization })
		mockSelectWhereLimitRows([])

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
		expect(dbMock.transaction).not.toHaveBeenCalled()
		expect(emailMock.sendTransactional).not.toHaveBeenCalled()
	})

	it("rejects DocOnChain sub-org creation before remote side effects when encryption key is missing", async () => {
		const mutableEnv = env as { DATA_ENCRYPTION_KEY?: string }
		const originalKey = mutableEnv.DATA_ENCRYPTION_KEY
		mutableEnv.DATA_ENCRYPTION_KEY = undefined
		const createSubOrganization = jest.fn()
		const service = createService({ createSubOrganization })
		mockSelectWhereLimitRows([])

		try {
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
			).rejects.toThrow(BadRequestException)
			expect(createSubOrganization).not.toHaveBeenCalled()
		} finally {
			mutableEnv.DATA_ENCRYPTION_KEY = originalKey
		}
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
				hasCredentials: true,
			}),
		])
		expect(result[0]).not.toHaveProperty("clientSecret")
	})

	it("enables stored credentials when DocOnChain lists the numeric org id as uuid", async () => {
		const service = createService({
			fetchSubOrganizations: jest.fn().mockResolvedValue([
				doconchainOrg({
					id: "dc-sub-1",
					uuid: "dc-sub-1",
				}),
			]),
		})
		const repaired = storedCredential({
			subOrganizationUuid: "dc-sub-1",
			doconchainOrganizationId: "dc-sub-1",
		})
		mockSelectWhereRows([storedCredential()])
		const updateWhere = jest.fn().mockResolvedValue(undefined)
		dbMock.update.mockReturnValue({ set: jest.fn().mockReturnValue({ where: updateWhere }) })
		const returning = jest.fn().mockResolvedValue([repaired])
		dbMock.insert.mockReturnValue({
			values: jest.fn().mockReturnValue({
				onConflictDoUpdate: jest.fn().mockReturnValue({ returning }),
			}),
		})
		dbMock.delete.mockReturnValue({
			where: jest.fn().mockResolvedValue(undefined),
		})

		const result = await service.listDoconchainSubOrgs()

		expect(result[0]).toMatchObject({
			id: "dc-sub-1",
			uuid: "dc-sub-1",
			clientId: "client-key-1",
			clientSecretMasked: "...1234",
			hasClientSecret: true,
			hasCredentials: true,
		})
	})

	it("re-attaches credentials when live uuid drifts from create-time numeric key", async () => {
		const service = createService({
			fetchSubOrganizations: jest.fn().mockResolvedValue([
				doconchainOrg({
					id: "26",
					uuid: "f1dbf695-7c66-4839-9297-66ba8026cfeb",
					name: "Salmon",
				}),
			]),
		})
		const stale = storedCredential({
			subOrganizationUuid: "26",
			doconchainOrganizationId: "26",
			name: "Salmon",
		})
		const repaired = storedCredential({
			subOrganizationUuid: "f1dbf695-7c66-4839-9297-66ba8026cfeb",
			doconchainOrganizationId: "26",
			name: "Salmon",
		})
		mockSelectWhereRows([stale])
		dbMock.update.mockReturnValue({
			set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
		})
		dbMock.insert.mockReturnValue({
			values: jest.fn().mockReturnValue({
				onConflictDoUpdate: jest.fn().mockReturnValue({
					returning: jest.fn().mockResolvedValue([repaired]),
				}),
			}),
		})
		dbMock.delete.mockReturnValue({
			where: jest.fn().mockResolvedValue(undefined),
		})

		const result = await service.listDoconchainSubOrgs()

		expect(result[0]).toMatchObject({
			uuid: "f1dbf695-7c66-4839-9297-66ba8026cfeb",
			hasCredentials: true,
			clientId: "client-key-1",
			clientSecretMasked: "...1234",
		})
		expect(dbMock.insert).toHaveBeenCalled()
		expect(dbMock.delete).toHaveBeenCalled()
	})

	it("includes admin when invite was stored under numeric id but list returns uuid", async () => {
		const service = createService({
			fetchSubOrganizations: jest.fn().mockResolvedValue([
				doconchainOrg({
					id: "26",
					uuid: "f1db-uuid",
					name: "Salmon",
				}),
			]),
		})
		const credentials = mockSelectChain([
			storedCredential({
				subOrganizationUuid: "f1db-uuid",
				doconchainOrganizationId: "26",
				name: "Salmon",
			}),
		])
		const links = mockSelectChain([{ uuid: "26", orgId: "26", qlegalSubOrgId: "firm-org-1" }])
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
		dbMock.update.mockReturnValue({
			set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
		})

		const result = await service.listDoconchainSubOrgs()

		expect(result[0]).toMatchObject({
			uuid: "f1db-uuid",
			adminUserId: "admin-user-1",
			adminName: "Maria Santos",
			adminEmail: "maria@firm.ph",
			hasCredentials: true,
		})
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
		dbMock.select.mockReset()
		dbMock.insert.mockReset()
		dbMock.update.mockReset()
		dbMock.transaction.mockReset()
		dbMock.delete.mockReset()
		dbMock.transaction.mockReset()
		emailMock.sendTransactional.mockResolvedValue(undefined)
	})

	it("rejects create when the admin email already owns an active firm", async () => {
		const createSubOrganization = jest.fn()
		const service = createService({ createSubOrganization })
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest
							.fn()
							.mockResolvedValue([
								{ id: "existing-user", platformRole: "sub_org_admin", deletedAt: null },
							]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ id: "firm-already" }]),
					}),
				}),
			})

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

	it("promotes an existing account that does not own an active firm", async () => {
		const service = createService({
			createSubOrganization: jest
				.fn()
				.mockResolvedValue(doconchainOrg({ clientSecret: "secret-value-1234" })),
		})
		mockCredentialInsert()
		const { tx, inserted } = mockProvisionTransaction()
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest
							.fn()
							.mockResolvedValue([
								{ id: "existing-user-1", platformRole: "none", deletedAt: null },
							]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ userId: "existing-user-1" }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([]),
					}),
				}),
			})

		const result = await service.createDoconchainSubOrg(
			{
				name: "New DocOnChain Sub Org",
				address: "Makati",
				subOrganizationTypeName: "Firm",
				adminName: "Maria Santos",
				adminEmail: "maria@firm.ph",
			},
			"admin-user-1"
		)

		expect(result.adminUserId).toBe("existing-user-1")
		expect(result.adminInvitePending).toBe(false)
		expect(tx.update).toHaveBeenCalledWith(users)
		expect(inserted).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ ownerId: "existing-user-1", kind: "firm" }),
				expect.objectContaining({
					userId: "existing-user-1",
					email: "maria@firm.ph",
					subOrgId: "firm-org-1",
					acceptedAt: expect.any(Date),
				}),
			])
		)
		expect(emailMock.sendTransactional).not.toHaveBeenCalled()
	})

	it("stores a placeholder invite when the email has no account yet", async () => {
		const service = createService({
			createSubOrganization: jest
				.fn()
				.mockResolvedValue(doconchainOrg({ clientSecret: "secret-value-1234" })),
		})
		mockCredentialInsert()
		const { inserted } = mockProvisionTransaction()
		mockSelectWhereLimitRows([])

		const result = await service.createDoconchainSubOrg(
			{
				name: "New DocOnChain Sub Org",
				address: "Makati",
				subOrganizationTypeName: "Firm",
				adminName: "Maria Santos",
				adminEmail: "maria@firm.ph",
			},
			"admin-user-1"
		)

		expect(result.adminUserId).toBeNull()
		expect(result.adminInvitePending).toBe(true)
		expect(inserted).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ ownerId: "admin-user-1", kind: "firm" }),
				expect.objectContaining({
					userId: null,
					email: "maria@firm.ph",
					adminName: "Maria Santos",
				}),
			])
		)
		expect(emailMock.sendTransactional).toHaveBeenCalled()
	})
})

describe("AdminService DocOnChain tenant listing", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		dbMock.select.mockReset()
		dbMock.insert.mockReset()
		dbMock.update.mockReset()
		dbMock.transaction.mockReset()
		dbMock.delete.mockReset()
		emailMock.sendTransactional.mockResolvedValue(undefined)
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
			{
				id: "m1",
				name: "enp@firm.ph",
				email: "enp@firm.ph",
				role: "Member",
				qlegalMember: false,
			},
		])
	})

	it("returns no users when a tenant admin has no sub-orgs", async () => {
		const service = createService()
		const result = await service.listUsers({}, { ...tenantCtx, subOrgIds: [] })
		expect(result.items).toEqual([])
		expect(result.total).toBe(0)
		expect(dbMock.select).not.toHaveBeenCalled()
	})

	it("returns users in paginated batches with total counts", async () => {
		const service = createService()
		const rows = [
			{
				user: userRow({ id: "user-1", name: "User One", email: "one@example.com" }),
				enp: null,
				client: null,
				subOrgName: null,
			},
			{
				user: userRow({ id: "user-2", name: "User Two", email: "two@example.com" }),
				enp: null,
				client: null,
				subOrgName: null,
			},
			{
				user: userRow({ id: "user-3", name: "User Three", email: "three@example.com" }),
				enp: null,
				client: null,
				subOrgName: null,
			},
		]
		dbMock.select
			.mockReturnValueOnce(selectJoinedWhereRows([{ n: 3 }]))
			.mockReturnValueOnce(selectJoinedWhereRows(rows))
			.mockReturnValueOnce(selectJoinedPagedRows([rows[2]]))

		const result = await service.listUsers({ page: 1, limit: 2 }, null)

		expect(result).toMatchObject({
			total: 3,
			page: 1,
			limit: 2,
			summary: {
				total: 3,
				active: 3,
				deactivated: 0,
				clients: 3,
			},
		})
		expect(result.items.map((user: AdminUser) => user.id)).toEqual(["user-3"])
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

	it("fails delete when QLegal firm membership could not be cleared", async () => {
		const service = createService(
			{
				fetchSubOrganizationMembers: jest
					.fn()
					.mockResolvedValue([
						{ id: "m-enp", email: "vega.clarence.09@gmail.com", role: "Member" },
					]),
				moveOrganizationMember: jest.fn().mockResolvedValue({}),
			},
			{
				detachExistingEnpByEmail: jest.fn().mockResolvedValue(false),
				isEnpEmailOnFirm: jest.fn().mockResolvedValue(true),
			}
		)
		mockSelectWhereLimitRows([{ qlegalSubOrgId: "firm-org-1" }])

		await expect(
			service.deleteDoconchainSubOrgMember(
				{ subOrganizationUuid: "dc-sub-uuid-1", subOrgMemberId: "m-enp" },
				"admin-user-1"
			)
		).rejects.toThrow(/could not clear QLegal firm membership/i)
	})

	it("returns DocOnChain members and detaches QLegal firm users before deleting a sub-org", async () => {
		const events: string[] = []
		const moveOrganizationMember = jest.fn().mockImplementation(async ({ memberId }) => {
			events.push(`move:${memberId}`)
			return {}
		})
		const deleteSubOrganization = jest.fn().mockImplementation(async () => {
			events.push("delete-sub-org")
			return { message: "deleted" }
		})
		const detachExistingEnpByEmail = jest.fn().mockImplementation(async (email: string) => {
			events.push(`detach:${email}`)
			return true
		})
		const service = createService(
			{
				deleteSubOrganization,
				fetchSubOrganizationMembers: jest.fn().mockResolvedValue([
					{ id: "owner-1", email: "owner@example.com", role: "Owner" },
					{ id: "admin-1", email: "admin@example.com", role: "Admin" },
					{ id: "secretary-1", email: "secretary@example.com", role: "Member" },
				]),
				moveOrganizationMember,
			},
			{ detachExistingEnpByEmail }
		)
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ qlegalSubOrgId: "firm-org-1" }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({
							limit: jest.fn().mockResolvedValue([]),
						}),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnThis(),
					where: jest.fn().mockResolvedValue([]),
				}),
			})
		mockAuditInsert()
		dbMock.delete.mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) })
		dbMock.update.mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockResolvedValue(undefined),
			}),
		})

		await service.deleteDoconchainSubOrg("dc-sub-uuid-1", "admin-user-1")

		expect(moveOrganizationMember).toHaveBeenCalledWith({
			memberId: "admin-1",
			organizationId: "parent-org-1",
			role: "Member",
		})
		expect(moveOrganizationMember).toHaveBeenCalledWith({
			memberId: "secretary-1",
			organizationId: "parent-org-1",
			role: "Member",
		})
		expect(moveOrganizationMember).not.toHaveBeenCalledWith(
			expect.objectContaining({ memberId: "owner-1" })
		)
		expect(detachExistingEnpByEmail).toHaveBeenCalledWith("admin@example.com", "firm-org-1")
		expect(detachExistingEnpByEmail).toHaveBeenCalledWith("secretary@example.com", "firm-org-1")
		expect(events).toEqual([
			"move:admin-1",
			"detach:admin@example.com",
			"move:secretary-1",
			"detach:secretary@example.com",
			"delete-sub-org",
		])
	})

	it("retires linked QLegal sub-org admin and secretaries when deleting a DocOnChain sub-org", async () => {
		const events: string[] = []
		const service = createService({
			deleteSubOrganization: jest.fn().mockResolvedValue({ message: "deleted" }),
			fetchSubOrganizationMembers: jest.fn().mockResolvedValue([]),
		})
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ qlegalSubOrgId: "firm-org-1" }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({
							limit: jest.fn().mockResolvedValue([{ ownerId: "former-admin-1" }]),
						}),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnThis(),
					where: jest
						.fn()
						.mockResolvedValue([
							{ secretaryUserId: "secretary-1" },
							{ secretaryUserId: "secretary-2" },
						]),
				}),
			})
		dbMock.update.mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockImplementation(() => {
					events.push("soft-delete-user")
					return Promise.resolve(undefined)
				}),
			}),
		})
		dbMock.delete.mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) })
		mockAuditInsert()

		await service.deleteDoconchainSubOrg("dc-sub-uuid-1", "admin-user-1")

		expect(events).toEqual([
			"soft-delete-user",
			"soft-delete-user",
			"soft-delete-user",
			"soft-delete-user",
		])
	})

	it("does not retire the deleting admin when they still own the placeholder firm", async () => {
		const softDeletedIds: unknown[] = []
		const service = createService({
			deleteSubOrganization: jest.fn().mockResolvedValue({ message: "deleted" }),
			fetchSubOrganizationMembers: jest.fn().mockResolvedValue([]),
		})
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ qlegalSubOrgId: "firm-org-1" }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({
							limit: jest.fn().mockResolvedValue([]),
						}),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnThis(),
					where: jest.fn().mockResolvedValue([{ secretaryUserId: "admin-user-1" }]),
				}),
			})
		const setMock = jest.fn().mockImplementation((values: { deletedAt?: Date }) => ({
			where: jest.fn().mockImplementation(() => {
				softDeletedIds.push(values)
				return Promise.resolve(undefined)
			}),
		}))
		dbMock.update.mockReturnValue({ set: setMock })
		dbMock.delete.mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) })
		mockAuditInsert()

		await service.deleteDoconchainSubOrg("dc-sub-uuid-1", "admin-user-1")

		// Only the sub-org row itself is soft-deleted; no user accounts.
		expect(softDeletedIds).toHaveLength(1)
	})
})

describe("AdminService secretary management", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		dbMock.select.mockReset()
		dbMock.insert.mockReset()
		dbMock.update.mockReset()
		dbMock.transaction.mockReset()
		hashPassword.mockResolvedValue("hashed-secretary-password")
	})

	it("lets a sub-org admin create a secretary in their single sub-org", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ id: "firm-sub-org-1", name: "Firm One" }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockResolvedValue([{ value: 3 }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
				}),
			})
		const insertedValues: unknown[] = []
		const tx = {
			insert: jest.fn((table: unknown) => ({
				values: jest.fn((values: unknown) => {
					insertedValues.push(values)
					return {
						returning: jest.fn().mockResolvedValue(
							table === users
								? [
										userRow({
											id: "secretary-1",
											name: "Case Secretary",
											email: "secretary@firm.ph",
											platformRole: "secretary",
										}),
									]
								: []
						),
					}
				}),
			})),
		}
		dbMock.transaction.mockImplementationOnce(async (cb: (t: typeof tx) => unknown) => cb(tx))

		const created = await service.createSecretary(
			{ name: "Case Secretary", email: "Secretary@Firm.PH" },
			subOrgAdminCtx.userId,
			subOrgAdminCtx
		)

		expect(created).toMatchObject({
			id: "secretary-1",
			email: "secretary@firm.ph",
			subOrgId: "firm-sub-org-1",
			subOrgName: "Firm One",
			coveredEnpCount: 3,
		})
		expect(insertedValues).toContainEqual(
			expect.objectContaining({
				secretaryUserId: "secretary-1",
				subOrgId: "firm-sub-org-1",
				createdByUserId: "sub-org-admin-1",
			})
		)
		expect(insertedValues).toContainEqual(
			expect.objectContaining({
				subOrgId: "firm-sub-org-1",
				eventType: "sub_org_secretary_created",
			})
		)
	})

	it("rejects secretary creation when actor is not tenant-scoped", async () => {
		const service = secretaryService(createService())

		await expect(
			service.createSecretary(
				{ name: "Case Secretary", email: "secretary@firm.ph" },
				"super-admin-1",
				{ ...subOrgAdminCtx, role: "super_admin" }
			)
		).rejects.toThrow("Only sub-organization admins can manage secretaries")
		expect(dbMock.select).not.toHaveBeenCalled()
	})

	it("rejects secretary creation when sub-org admin has zero or multiple sub-org ids", async () => {
		const service = secretaryService(createService())

		for (const subOrgIds of [[], ["firm-sub-org-1", "firm-sub-org-2"]]) {
			await expect(
				service.createSecretary(
					{ name: "Case Secretary", email: "secretary@firm.ph" },
					subOrgAdminCtx.userId,
					{ ...subOrgAdminCtx, subOrgIds }
				)
			).rejects.toThrow("Secretary management requires exactly one sub-organization")
		}
		expect(dbMock.select).not.toHaveBeenCalled()
	})

	it("lists only secretaries in the sub-org admin's sub-org", async () => {
		const service = secretaryService(createService())
		const orderBy = jest.fn().mockResolvedValue([
			{
				user: userRow({
					id: "secretary-1",
					name: "Case Secretary",
					email: "secretary@firm.ph",
					platformRole: "secretary",
				}),
				subOrgId: "firm-sub-org-1",
				subOrgName: "Firm One",
			},
		])
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						innerJoin: jest.fn().mockReturnValue({
							where: jest.fn().mockReturnValue({ orderBy }),
						}),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockResolvedValue([{ value: 2 }]),
					}),
				}),
			})

		await expect(service.listSecretaries(subOrgAdminCtx)).resolves.toEqual([
			expect.objectContaining({
				id: "secretary-1",
				subOrgId: "firm-sub-org-1",
				subOrgName: "Firm One",
				coveredEnpCount: 2,
			}),
		])
	})

	it("reports coveredEnpCount from current enp_profiles rows", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						innerJoin: jest.fn().mockReturnValue({
							where: jest.fn().mockReturnValue({ orderBy: jest.fn().mockResolvedValue([]) }),
						}),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockResolvedValue([{ value: 4 }]),
					}),
				}),
			})

		await expect(service.listSecretaries(subOrgAdminCtx)).resolves.toEqual([])
	})

	it("deactivates a secretary only when they belong to the sub-org admin's sub-org", async () => {
		const service = secretaryService(createService())
		mockSelectWhereLimitRows([{ id: "membership-1" }])
		mockSelectWhereLimitRows([
			userRow({ id: "secretary-1", platformRole: "secretary", deletedAt: null }),
		])
		const tx = {
			update: jest.fn().mockReturnValue({
				set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
			}),
			insert: jest.fn().mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) }),
		}
		dbMock.transaction.mockImplementationOnce(async (cb: (t: typeof tx) => unknown) => cb(tx))

		await expect(
			service.deactivateSecretary("secretary-1", subOrgAdminCtx.userId, subOrgAdminCtx)
		).resolves.toEqual({ ok: true })
		expect(tx.update).toHaveBeenCalledWith(users)
		expect(tx.insert).toHaveBeenCalledWith(auditEvents)
	})

	it("rejects secretary creation when a non-deleted user already has the email", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ id: "firm-sub-org-1", name: "Firm One" }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockResolvedValue([{ value: 3 }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest
							.fn()
							.mockResolvedValue([userRow({ id: "existing-user", email: "secretary@firm.ph" })]),
					}),
				}),
			})

		await expect(
			service.createSecretary(
				{ name: "Case Secretary", email: "Secretary@Firm.PH" },
				subOrgAdminCtx.userId,
				subOrgAdminCtx
			)
		).rejects.toBeInstanceOf(BadRequestException)

		expect(hashPassword).not.toHaveBeenCalled()
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("returns a temporary password only from create, never from list", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ id: "firm-sub-org-1", name: "Firm One" }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockResolvedValue([{ value: 3 }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
				}),
			})
		const tx = {
			insert: jest.fn((table: unknown) => {
				const returning = jest.fn().mockResolvedValue(
					table === users
						? [
								userRow({
									id: "secretary-1",
									name: "Case Secretary",
									email: "secretary@firm.ph",
									platformRole: "secretary",
								}),
							]
						: []
				)
				return { values: jest.fn().mockReturnValue({ returning }) }
			}),
		}
		dbMock.transaction.mockImplementationOnce(async (cb: (t: typeof tx) => unknown) => cb(tx))
		dbMock.insert.mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) })

		const created = await service.createSecretary(
			{ name: "Case Secretary", email: "Secretary@Firm.PH" },
			subOrgAdminCtx.userId,
			subOrgAdminCtx
		)

		expect(created).toMatchObject({
			id: "secretary-1",
			email: "secretary@firm.ph",
			name: "Case Secretary",
			role: "secretary",
			isActive: true,
		})
		expect(typeof created.temporaryPassword).toBe("string")
		expect((created.temporaryPassword as string).length).toBeGreaterThanOrEqual(16)
		expect(hashPassword).toHaveBeenCalledWith(created.temporaryPassword)
		expect(tx.insert).toHaveBeenCalledWith(accounts)

		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						innerJoin: jest.fn().mockReturnValue({
							where: jest.fn().mockReturnValue({
								orderBy: jest.fn().mockResolvedValue([
									{
										user: userRow({
											id: "secretary-1",
											name: "Case Secretary",
											email: "secretary@firm.ph",
											platformRole: "secretary",
										}),
										subOrgId: "firm-sub-org-1",
										subOrgName: "Firm One",
									},
								]),
							}),
						}),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockResolvedValue([{ value: 3 }]),
					}),
				}),
			})

		const listed = await service.listSecretaries(subOrgAdminCtx)

		expect(listed).toEqual([
			expect.objectContaining({
				id: "secretary-1",
				email: "secretary@firm.ph",
				name: "Case Secretary",
				role: "secretary",
				subOrgId: "firm-sub-org-1",
				subOrgName: "Firm One",
				coveredEnpCount: 3,
			}),
		])
		expect(listed[0]).not.toHaveProperty("temporaryPassword")
	})

	it("links secretary creation to the tenant sub-organization", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ id: "firm-sub-org-1", name: "Firm One" }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockResolvedValue([{ value: 3 }]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
				}),
			})
		const insertedTables: unknown[] = []
		const insertedValues: unknown[] = []
		const tx = {
			insert: jest.fn((table: unknown) => {
				insertedTables.push(table)
				return {
					values: jest.fn((values: unknown) => {
						insertedValues.push(values)
						return {
							returning: jest.fn().mockResolvedValue(
								table === users
									? [
											userRow({
												id: "secretary-tenant-1",
												name: "Tenant Secretary",
												email: "secretary@firm.ph",
												platformRole: "secretary",
											}),
										]
									: []
							),
						}
					}),
				}
			}),
		}
		dbMock.transaction.mockImplementationOnce(async (cb: (t: typeof tx) => unknown) => cb(tx))

		const created = await service.createSecretary(
			{ name: "Tenant Secretary", email: "secretary@firm.ph" },
			subOrgAdminCtx.userId,
			subOrgAdminCtx
		)

		expect(created).toMatchObject({ id: "secretary-tenant-1", role: "secretary" })
		expect(insertedTables).toContain(secretarySubOrgMemberships)
		expect(insertedValues).toContainEqual(
			expect.objectContaining({
				secretaryUserId: "secretary-tenant-1",
				subOrgId: "firm-sub-org-1",
				createdByUserId: subOrgAdminCtx.userId,
			})
		)
	})
})

describe("AdminService markTicketViewed", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		dbMock.select.mockReset()
		dbMock.insert.mockReset()
		dbMock.update.mockReset()
	})

	it("sets firstViewedAt and firstViewedByUserId when the ticket is unread", async () => {
		const service = createService()
		const existing = ticketRow()
		const viewedAt = new Date("2026-09-03T01:00:00.000Z")
		const updated = ticketRow({
			firstViewedAt: viewedAt,
			firstViewedByUserId: "super-admin-1",
			updatedAt: viewedAt,
		})
		mockSelectWhereLimitRows([existing])
		const { auditValues, set } = mockTicketStatusTransaction([updated])

		const result = await service.markTicketViewed(42, "super-admin-1")

		expect(result).toMatchObject({
			id: 42,
			ticketCode: "PAY-42-TICKET",
			category: "payment",
			firstViewedAt: "2026-09-03T01:00:00.000Z",
			firstViewedByUserId: "super-admin-1",
			isUnread: false,
		})
		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({
				firstViewedAt: expect.any(Date),
				firstViewedByUserId: "super-admin-1",
				updatedAt: expect.any(Date),
			})
		)
		expect(auditValues).toHaveBeenCalledTimes(1)
		expect(auditValues).toHaveBeenCalledWith(
			expect.objectContaining({
				actorUserId: "super-admin-1",
				eventType: "admin_ticket_viewed",
				targetTable: "tickets",
				targetId: "42",
				payload: { firstView: true },
			})
		)
	})

	it("does not overwrite firstViewedAt when the ticket was already viewed", async () => {
		const service = createService()
		const firstViewedAt = new Date("2026-09-02T12:00:00.000Z")
		mockSelectWhereLimitRows([
			ticketRow({
				firstViewedAt,
				firstViewedByUserId: "original-admin",
			}),
		])
		const { auditValues } = mockAuditInsert()

		const result = await service.markTicketViewed(42, "super-admin-1")

		expect(result).toMatchObject({
			firstViewedAt: "2026-09-02T12:00:00.000Z",
			firstViewedByUserId: "original-admin",
			isUnread: false,
		})
		expect(dbMock.update).not.toHaveBeenCalled()
		expect(auditValues).not.toHaveBeenCalled()
	})

	it("returns the current viewed ticket when another admin wins the first-view race", async () => {
		const service = createService()
		const firstViewedAt = new Date("2026-09-03T01:30:00.000Z")
		const firstSelect = mockSelectWhereLimitRows([ticketRow()])
		const secondSelect = mockSelectWhereLimitRows([
			ticketRow({
				firstViewedAt,
				firstViewedByUserId: "winning-admin",
			}),
		])
		dbMock.select
			.mockReturnValueOnce({ from: firstSelect.from })
			.mockReturnValueOnce({ from: secondSelect.from })
		const { auditValues } = mockTicketStatusTransaction([])

		const result = await service.markTicketViewed(42, "losing-admin")

		expect(result).toMatchObject({
			id: 42,
			firstViewedAt: "2026-09-03T01:30:00.000Z",
			firstViewedByUserId: "winning-admin",
			isUnread: false,
		})
		expect(dbMock.select).toHaveBeenCalledTimes(2)
		expect(auditValues).not.toHaveBeenCalled()
	})

	it("rolls back the first-view update when its audit insert fails", async () => {
		const service = createService()
		mockSelectWhereLimitRows([ticketRow()])
		const auditFailure = new Error("audit unavailable")
		mockTicketStatusTransaction(
			[ticketRow({ firstViewedByUserId: "super-admin-1" })],
			jest.fn().mockRejectedValue(auditFailure)
		)

		await expect(service.markTicketViewed(42, "super-admin-1")).rejects.toThrow(auditFailure)
	})

	it("filters unread tickets in listTickets", async () => {
		const service = createService()
		const countWhere = jest.fn().mockResolvedValue([{ n: 0 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		const statusFrom = jest.fn().mockReturnValue({
			groupBy: jest.fn().mockResolvedValue([]),
		})
		dbMock.select
			.mockReturnValueOnce({ from: countFrom })
			.mockReturnValueOnce({ from: listFrom })
			.mockReturnValueOnce({ from: statusFrom })

		await service.listTickets({ limit: 20, offset: 0, readStatus: "unread" })

		expect(objectGraphContainsReference(countWhere.mock.calls[0]?.[0], tickets.firstViewedAt)).toBe(
			true
		)
		expect(objectGraphContainsReference(listWhere.mock.calls[0]?.[0], tickets.firstViewedAt)).toBe(
			true
		)
	})

	it("returns a count for each ticket status", async () => {
		const service = createService()
		const countWhere = jest.fn().mockResolvedValue([{ n: 10 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		const statusGroupBy = jest.fn().mockResolvedValue([
			{ status: "received", n: 4 },
			{ status: "in_progress", n: 3 },
			{ status: "resolved", n: 2 },
			{ status: "closed", n: 1 },
		])
		const statusFrom = jest.fn().mockReturnValue({ groupBy: statusGroupBy })
		dbMock.select
			.mockReturnValueOnce({ from: countFrom })
			.mockReturnValueOnce({ from: listFrom })
			.mockReturnValueOnce({ from: statusFrom })

		const result = await service.listTickets({ limit: 20, offset: 0, readStatus: "all" })

		expect(result.statusCounts).toEqual({
			received: 4,
			inProgress: 3,
			resolved: 2,
			closed: 1,
		})
	})

	it("filters listTickets by active status group", async () => {
		const service = createService()
		const countWhere = jest.fn().mockResolvedValue([{ n: 0 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		const statusFrom = jest.fn().mockReturnValue({
			groupBy: jest.fn().mockResolvedValue([]),
		})
		dbMock.select
			.mockReturnValueOnce({ from: countFrom })
			.mockReturnValueOnce({ from: listFrom })
			.mockReturnValueOnce({ from: statusFrom })

		await service.listTickets({
			limit: 20,
			offset: 0,
			readStatus: "all",
			statusGroup: "active",
		})

		expect(objectGraphContainsReference(countWhere.mock.calls[0]?.[0], tickets.status)).toBe(true)
		expect(objectGraphContainsReference(listWhere.mock.calls[0]?.[0], tickets.status)).toBe(true)
	})

	it("filters tickets by category", async () => {
		const service = createService()
		const countWhere = jest.fn().mockResolvedValue([{ n: 0 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		const statusFrom = jest.fn().mockReturnValue({
			groupBy: jest.fn().mockResolvedValue([]),
		})
		dbMock.select
			.mockReturnValueOnce({ from: countFrom })
			.mockReturnValueOnce({ from: listFrom })
			.mockReturnValueOnce({ from: statusFrom })

		await service.listTickets({
			limit: 20,
			offset: 0,
			readStatus: "all",
			category: "payment",
		} as never)

		expect(objectGraphContainsReference(countWhere.mock.calls[0]?.[0], tickets.category)).toBe(true)
		expect(objectGraphContainsReference(listWhere.mock.calls[0]?.[0], tickets.category)).toBe(true)
	})

	it("searches tickets by their category-derived ticket code", async () => {
		const service = createService()
		const countWhere = jest.fn().mockResolvedValue([{ n: 0 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		const statusFrom = jest.fn().mockReturnValue({
			groupBy: jest.fn().mockResolvedValue([]),
		})
		dbMock.select
			.mockReturnValueOnce({ from: countFrom })
			.mockReturnValueOnce({ from: listFrom })
			.mockReturnValueOnce({ from: statusFrom })

		await service.listTickets({
			limit: 20,
			offset: 0,
			readStatus: "all",
			q: "PAY-42-TICKET",
		})

		expect(objectGraphContainsReference(countWhere.mock.calls[0]?.[0], tickets.category)).toBe(true)
		expect(objectGraphContainsReference(countWhere.mock.calls[0]?.[0], tickets.id)).toBe(true)
		expect(objectGraphContainsReference(listWhere.mock.calls[0]?.[0], tickets.category)).toBe(true)
		expect(objectGraphContainsReference(listWhere.mock.calls[0]?.[0], tickets.id)).toBe(true)
	})

	it("includes legacy missing categories for other filters and ticket-code searches", async () => {
		const service = createService()
		const countWhere = jest.fn().mockResolvedValue([{ n: 0 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		const statusFrom = jest.fn().mockReturnValue({
			groupBy: jest.fn().mockResolvedValue([]),
		})
		dbMock.select
			.mockReturnValueOnce({ from: countFrom })
			.mockReturnValueOnce({ from: listFrom })
			.mockReturnValueOnce({ from: statusFrom })
			.mockReturnValueOnce({ from: countFrom })
			.mockReturnValueOnce({ from: listFrom })
			.mockReturnValueOnce({ from: statusFrom })

		await service.listTickets({
			limit: 20,
			offset: 0,
			readStatus: "all",
			category: "other",
		} as never)
		await service.listTickets({
			limit: 20,
			offset: 0,
			readStatus: "all",
			q: "OTHER-42-TICKET",
		})

		expect(dialect.sqlToQuery(countWhere.mock.calls[0]?.[0]).sql).toContain(
			'"tickets"."category" is null'
		)
		expect(dialect.sqlToQuery(countWhere.mock.calls[1]?.[0]).sql).toContain(
			'"tickets"."category" is null'
		)
	})
})

describe("AdminService updateTicketStatus", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		dbMock.select.mockReset()
		dbMock.insert.mockReset()
		dbMock.update.mockReset()
	})

	it("persists and audits an authenticated status transition before sending its email", async () => {
		const service = createService()
		const existing = ticketRow({ status: "received", authorId: "client-1" })
		const updated = ticketRow({ status: "in_progress", authorId: "client-1" })
		mockSelectWhereLimitRows([existing])
		const { auditValues } = mockTicketStatusTransaction([updated])

		const result = await service.updateTicketStatus(42, "in_progress", "super-admin-1")

		expect(result.status).toBe("in_progress")
		expect(auditValues).toHaveBeenCalledWith(
			expect.objectContaining({
				eventType: "admin_ticket_status_updated",
				payload: { from: "received", to: "in_progress" },
			})
		)
		expect(emailMock.sendTransactional).toHaveBeenCalledWith(
			"maria@example.com",
			"ticket_status_updated",
			{
				ticketId: "42",
				ticketCode: "PAY-42-TICKET",
				subject: "Billing concern",
				category: "Payment",
				previousStatus: "Received",
				newStatus: "In progress",
			}
		)
		expect(auditValues.mock.invocationCallOrder[0]).toBeLessThan(
			emailMock.sendTransactional.mock.invocationCallOrder[0] ?? Infinity
		)
	})

	it("does not persist, audit, or email a no-op status update", async () => {
		const service = createService()
		mockSelectWhereLimitRows([ticketRow({ status: "received", authorId: "client-1" })])
		const { auditValues } = mockAuditInsert()

		const result = await service.updateTicketStatus(42, "received", "super-admin-1")

		expect(result.status).toBe("received")
		expect(dbMock.update).not.toHaveBeenCalled()
		expect(auditValues).not.toHaveBeenCalled()
		expect(emailMock.sendTransactional).not.toHaveBeenCalled()
	})

	it("rejects a stale status transition without auditing or emailing", async () => {
		const service = createService()
		const existing = ticketRow({ status: "received", authorId: "client-1" })
		mockSelectWhereLimitRows([existing])
		const { auditValues, where } = mockTicketStatusTransaction([])

		await expect(service.updateTicketStatus(42, "resolved", "super-admin-1")).rejects.toThrow(
			new ConflictException("Ticket 42 status changed before update")
		)

		expect(dialect.sqlToQuery(where.mock.calls[0]?.[0]).sql).toContain('"tickets"."status" = $2')
		expect(auditValues).not.toHaveBeenCalled()
		expect(emailMock.sendTransactional).not.toHaveBeenCalled()
	})

	it("does not email a transitioned legacy anonymous ticket", async () => {
		const service = createService()
		mockSelectWhereLimitRows([ticketRow({ status: "received", authorId: null })])
		const { auditValues } = mockTicketStatusTransaction([
			ticketRow({ status: "resolved", authorId: null }),
		])

		const result = await service.updateTicketStatus(42, "resolved", "super-admin-1")

		expect(result.status).toBe("resolved")
		expect(auditValues).toHaveBeenCalledTimes(1)
		expect(emailMock.sendTransactional).not.toHaveBeenCalled()
	})

	it("returns the persisted status update when authenticated email delivery fails", async () => {
		const service = createService()
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation()
		try {
			mockSelectWhereLimitRows([ticketRow({ status: "received", authorId: "client-1" })])
			const { auditValues } = mockTicketStatusTransaction([
				ticketRow({ status: "resolved", authorId: "client-1" }),
			])
			emailMock.sendTransactional.mockRejectedValueOnce(new Error("provider unavailable"))

			const result = await service.updateTicketStatus(42, "resolved", "super-admin-1")

			expect(result.status).toBe("resolved")
			expect(auditValues).toHaveBeenCalledTimes(1)
			expect(warn).toHaveBeenCalledWith(
				"Failed to send ticket status email for ticket 42 (PAY-42-TICKET): provider unavailable"
			)
		} finally {
			warn.mockRestore()
		}
	})

	it("aborts the transactional status update when its audit insert fails and does not email", async () => {
		const service = createService()
		mockSelectWhereLimitRows([ticketRow({ status: "received", authorId: "client-1" })])
		const auditFailure = new Error("audit unavailable")
		const auditValues = jest.fn().mockRejectedValue(auditFailure)
		const returning = jest
			.fn()
			.mockResolvedValue([ticketRow({ status: "resolved", authorId: "client-1" })])
		const where = jest.fn().mockReturnValue({ returning })
		const set = jest.fn().mockReturnValue({ where })
		const tx = {
			update: jest.fn().mockReturnValue({ set }),
			insert: jest.fn().mockReturnValue({ values: auditValues }),
		}
		dbMock.transaction.mockImplementation(async callback => callback(tx))

		await expect(service.updateTicketStatus(42, "resolved", "super-admin-1")).rejects.toThrow(
			auditFailure
		)

		expect(dbMock.transaction).toHaveBeenCalledTimes(1)
		expect(tx.update).toHaveBeenCalledWith(tickets)
		expect(tx.insert).toHaveBeenCalledWith(auditEvents)
		expect(dialect.sqlToQuery(where.mock.calls[0]?.[0]).sql).toContain('"tickets"."status" = $2')
		expect(emailMock.sendTransactional).not.toHaveBeenCalled()
	})
})

describe("AdminService ticketAnalytics", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("excludes anonymous tickets and incomplete response and resolution durations", async () => {
		const service = createService()
		dbMock.execute.mockResolvedValue({
			rows: [
				{
					summary: {
						submitted: 4,
						unread: 1,
						open: 1,
						inProgress: 1,
						resolved: 1,
						closed: 0,
					},
					timing: {
						responseRate: 50,
						averageFirstResponseMinutes: 30,
						averageResolutionMinutes: 120,
					},
					categoryBreakdown: [{ key: "technical", count: 4 }],
					statusBreakdown: [{ key: "resolved", count: 1 }],
					trend: [{ date: "2026-09-14", submitted: 4, resolved: 1 }],
				},
			],
		} as never)

		const result = await service.ticketAnalytics({
			from: "2026-09-14",
			to: "2026-09-14",
			category: "technical",
		})

		expect(result).toEqual({
			range: { from: "2026-09-14", to: "2026-09-14" },
			totals: { submitted: 4, unread: 1, open: 1, inProgress: 1, resolved: 1, closed: 0 },
			timing: {
				responseRate: 50,
				averageFirstResponseMinutes: 30,
				averageResolutionMinutes: 120,
			},
			categoryBreakdown: [{ key: "technical", count: 4 }],
			statusBreakdown: [{ key: "resolved", count: 1 }],
			trend: [{ date: "2026-09-14", submitted: 4, resolved: 1 }],
		})
		const query = dialect.sqlToQuery(dbMock.execute.mock.calls[0]?.[0])
		expect(query.sql).toContain("t.author_id is not null")
		expect(query.sql).toContain(
			"INNER JOIN filtered_tickets AS ticket ON ticket.id = message.ticket_id"
		)
		expect(query.sql).toContain("MIN(message.created_at) AS responded_at")
		expect(query.sql).toContain("GROUP BY message.ticket_id")
		expect(query.sql).toContain("MIN(audit.occurred_at) AS resolved_at")
		expect(query.sql).toContain("AND audit.payload->>'to' IN ('resolved', 'closed')")
	})

	it("binds date strings to SQL-side half-open bounds and includes legacy null categories", async () => {
		const service = createService()
		dbMock.execute.mockResolvedValue({ rows: [] } as never)

		const result = await service.ticketAnalytics({
			from: "2026-09-14",
			to: "2026-09-14",
			category: "other",
		})

		expect(result).toEqual({
			range: { from: "2026-09-14", to: "2026-09-14" },
			totals: { submitted: 0, unread: 0, open: 0, inProgress: 0, resolved: 0, closed: 0 },
			timing: {
				responseRate: 0,
				averageFirstResponseMinutes: null,
				averageResolutionMinutes: null,
			},
			categoryBreakdown: [],
			statusBreakdown: [],
			trend: [],
		})

		const query = dialect.sqlToQuery(dbMock.execute.mock.calls[0]?.[0])
		expect(query.sql).toContain("t.created_at >= $1::date")
		expect(query.sql).toContain("t.created_at < ($2::date + interval '1 day')")
		expect(query.sql).toContain("t.category = $3 OR t.category IS NULL")
		expect(query.sql).toContain("generate_series($5::date, $6::date, interval '1 day')")
		expect(query.sql).toMatch(
			/WHERE resolved_at >= \$7::date\s+AND resolved_at < \(\$8::date \+ interval '1 day'\)/
		)
		expect(query.params).toEqual([
			"2026-09-14",
			"2026-09-14",
			"other",
			"other",
			"2026-09-14",
			"2026-09-14",
			"2026-09-14",
			"2026-09-14",
		])
		expect(query.params.every(param => typeof param === "string")).toBe(true)
	})

	it("counts first authenticated resolution events in range even when the ticket predates the submission cohort", async () => {
		const service = createService()
		dbMock.execute.mockResolvedValue({
			rows: [
				{
					summary: { submitted: 0, unread: 0, open: 0, inProgress: 0, resolved: 0, closed: 0 },
					timing: {
						responseRate: 0,
						averageFirstResponseMinutes: null,
						averageResolutionMinutes: null,
					},
					categoryBreakdown: [],
					statusBreakdown: [],
					trend: [{ date: "2026-09-14", submitted: 0, resolved: 1 }],
				},
			],
		} as never)

		const result = await service.ticketAnalytics({ from: "2026-09-14", to: "2026-09-14" })

		expect(result.trend).toEqual([{ date: "2026-09-14", submitted: 0, resolved: 1 }])
		const query = dialect.sqlToQuery(dbMock.execute.mock.calls[0]?.[0])
		expect(query.sql).toContain("resolution_eligible_tickets AS")
		expect(query.sql).not.toContain("audit.actor_user_id IS NOT NULL")
		expect(query.sql).toContain("FROM first_resolutions")
		expect(query.sql).toContain("WHERE resolved_at >=")
	})
})
