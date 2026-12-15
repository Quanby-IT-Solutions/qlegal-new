import { BadRequestException, ForbiddenException, Logger } from "@nestjs/common"

import type { AdminUser, AdminUserSummary } from "@repo/contracts"
import {
	auditEvents,
	doconchainSubOrgCredentials,
	secretaryInvites,
	secretarySubOrgMemberships,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { encryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"
import { AdminService } from "@/modules/v1/admin/admin.service"

jest.mock("@repo/auth", () => ({
	claimPendingSubOrgAdminInvite: jest.fn().mockResolvedValue(false),
}))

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
	// T-008: role labels, capabilities and the account-role predicate are pure; use the real ones.
	...(() => {
		const actual = jest.requireActual("@repo/contracts")
		return {
			can: actual.can,
			capabilitiesFor: actual.capabilitiesFor,
			resolveAccountRole: actual.resolveAccountRole,
			roleLabel: actual.roleLabel,
		}
	})(),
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

const dbMock = db as unknown as {
	execute: jest.Mock
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	delete: jest.Mock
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
		{} as never,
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

function captureListUsersWheres() {
	const wheres: unknown[] = []
	const remember = (clause: unknown, next: unknown) => {
		wheres.push(clause)
		return next
	}
	const joined = (rows: unknown[]) => {
		const chain = {
			leftJoin: jest.fn(),
			where: jest.fn((clause: unknown) => remember(clause, Promise.resolve(rows))),
		}
		chain.leftJoin.mockReturnValue(chain)
		return { from: jest.fn().mockReturnValue(chain) }
	}
	const offset = jest.fn().mockResolvedValue([])
	const limit = jest.fn().mockReturnValue({ offset })
	const orderBy = jest.fn().mockReturnValue({ limit })
	const paged = {
		leftJoin: jest.fn(),
		where: jest.fn((clause: unknown) => remember(clause, { orderBy })),
	}
	paged.leftJoin.mockReturnValue(paged)
	dbMock.select
		.mockReturnValueOnce(joined([{ n: 0 }]))
		.mockReturnValueOnce(joined([]))
		.mockReturnValueOnce({ from: jest.fn().mockReturnValue(paged) })
	return wheres
}

function sqlInspection(node: unknown) {
	const found = { text: "", dates: [] as Date[], strings: [] as string[] }
	const seen = new WeakSet<object>()
	const visit = (current: unknown) => {
		if (!current || typeof current !== "object" || seen.has(current)) return
		seen.add(current)
		const record = current as {
			queryChunks?: unknown[]
			value?: unknown
			name?: unknown
			columnType?: unknown
			encoder?: unknown
		}
		if (!Array.isArray(record.queryChunks)) return
		for (const chunk of record.queryChunks) {
			if (typeof chunk === "string") {
				found.strings.push(chunk)
				continue
			}
			if (!chunk || typeof chunk !== "object") continue
			const part = chunk as {
				value?: unknown
				name?: unknown
				columnType?: unknown
				encoder?: unknown
				queryChunks?: unknown[]
			}
			if (Array.isArray(part.value)) {
				found.text += part.value.join("")
				continue
			}
			if (typeof part.name === "string" && part.columnType) {
				found.text += part.name
				continue
			}
			if (part.encoder && "value" in part) {
				if (part.value instanceof Date) found.dates.push(part.value)
				else if (typeof part.value === "string") found.strings.push(part.value)
				continue
			}
			visit(chunk)
		}
	}
	visit(node)
	return found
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
		platformRole: "none",
		complianceAuditAccess: false,
		signupBrand: null,
		termsAcceptedAt: null,
		emailMfaEnabled: false,
		kycBypass: false,
		kycNameReviewRequired: false,
		kycNameCaptureSettled: false,
		accountTier: "normal",
		lastSeenAt: null,
		activeWorkspace: "personal",
		phoneE164: null,
		deletedAt: null,
		createdAt: now,
		updatedAt: now,
		...overrides,
	}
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
				// T-009 H1: the promote update is a compare-and-swap that returns the row.
				where: jest.fn().mockImplementation(() =>
					Object.assign(Promise.resolve(undefined), {
						returning: jest.fn().mockResolvedValue([{ id: "existing-user-1" }]),
					})
				),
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
	adminSubOrgIds: ["firm-org-1"],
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
	adminSubOrgIds: ["firm-sub-org-1"],
	complianceAuditAccess: false,
	activeContext: "firm" as const,
	activeSubOrgId: "firm-sub-org-1",
	availableContexts: {
		personal: true,
		firm: { subOrgId: "firm-sub-org-1", name: "Firm One" },
	},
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

	it("keeps the sub-org when DocOnChain does not return a client secret", async () => {
		const deleteSubOrganization = jest.fn().mockResolvedValue({ message: "ok" })
		const service = createService({
			createSubOrganization: jest.fn().mockResolvedValue(doconchainOrg({ clientSecret: null })),
			deleteSubOrganization,
		})
		mockSelectWhereLimitRows([])
		mockProvisionTransaction()
		mockAuditInsert()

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

		expect(deleteSubOrganization).not.toHaveBeenCalled()
		expect(dbMock.transaction).toHaveBeenCalled()
		expect(result).toMatchObject({ hasCredentials: false })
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
		const result = await service.listUsers({}, { ...tenantCtx, subOrgIds: [], adminSubOrgIds: [] })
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
	})

	function selectLimit(rows: unknown[]) {
		return {
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue(rows) }),
			}),
		}
	}

	function selectCoverage(value: number) {
		return {
			from: jest.fn().mockReturnValue({
				innerJoin: jest.fn().mockReturnValue({
					where: jest.fn().mockResolvedValue([{ value }]),
				}),
			}),
		}
	}

	function inviteRow(overrides: Record<string, unknown> = {}) {
		const now = new Date("2026-10-05T00:00:00.000Z")
		return {
			id: "invite-1",
			userId: null,
			subOrgId: "firm-sub-org-1",
			email: "secretary@firm.ph",
			name: "Case Secretary",
			kind: "enp",
			createdByUserId: "sub-org-admin-1",
			expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
			acceptedAt: null,
			revokedAt: null,
			createdAt: now,
			updatedAt: now,
			...overrides,
		}
	}

	/** Sub-org, coverage, existing user, pending admin invite, pending secretary invite. */
	function mockCreateLookups(input: {
		existingUser?: unknown[]
		adminInvite?: unknown[]
		pendingInvite?: unknown[]
	}) {
		dbMock.select
			.mockReturnValueOnce(selectLimit([{ id: "firm-sub-org-1", name: "Firm One" }]))
			.mockReturnValueOnce(selectCoverage(3))
			.mockReturnValueOnce(selectLimit(input.existingUser ?? []))
			.mockReturnValueOnce(selectLimit(input.adminInvite ?? []))
			.mockReturnValueOnce(selectLimit(input.pendingInvite ?? []))
	}

	function mockInviteTransaction(saved: Record<string, unknown>) {
		const inserted: Array<{ table: unknown; values: unknown }> = []
		const updated: Array<{ table: unknown; values: unknown }> = []
		const tx = {
			insert: jest.fn((table: unknown) => ({
				values: jest.fn((values: unknown) => {
					inserted.push({ table, values })
					return { returning: jest.fn().mockResolvedValue([saved]) }
				}),
			})),
			update: jest.fn((table: unknown) => ({
				set: jest.fn((values: unknown) => {
					updated.push({ table, values })
					return {
						where: jest.fn().mockReturnValue({
							returning: jest.fn().mockResolvedValue([saved]),
						}),
					}
				}),
			})),
		}
		dbMock.transaction.mockImplementationOnce(async (cb: (t: typeof tx) => unknown) => cb(tx))
		return { tx, inserted, updated }
	}

	it("stores a pending invite and emails a pre-filled sign-up link instead of creating an account", async () => {
		const service = secretaryService(createService())
		mockCreateLookups({})
		const { inserted } = mockInviteTransaction(inviteRow())

		const created = await service.createSecretary(
			{ name: "Case Secretary", email: "Secretary@Firm.PH" },
			subOrgAdminCtx.userId,
			subOrgAdminCtx
		)

		expect(created).toMatchObject({
			id: "invite-1",
			email: "secretary@firm.ph",
			name: "Case Secretary",
			role: "secretary",
			isActive: true,
			invitePending: true,
			subOrgId: "firm-sub-org-1",
			subOrgName: "Firm One",
			coveredEnpCount: 3,
		})
		expect(created).not.toHaveProperty("temporaryPassword")
		expect(inserted).toContainEqual({
			table: secretaryInvites,
			values: expect.objectContaining({
				subOrgId: "firm-sub-org-1",
				email: "secretary@firm.ph",
				name: "Case Secretary",
				kind: "enp",
				createdByUserId: "sub-org-admin-1",
			}),
		})
		expect(inserted.some(entry => entry.table === users)).toBe(false)
		expect(inserted.some(entry => entry.table === secretarySubOrgMemberships)).toBe(false)
		expect(inserted).toContainEqual({
			table: auditEvents,
			values: expect.objectContaining({
				subOrgId: "firm-sub-org-1",
				eventType: "sub_org_secretary_invited",
			}),
		})
		expect(emailMock.sendTransactional).toHaveBeenCalledWith(
			"secretary@firm.ph",
			"secretary_invite",
			expect.objectContaining({
				orgName: "Firm One",
				roleLabel: "ENP Secretary",
				registerUrl: "https://app.test/register?email=secretary%40firm.ph",
			})
		)
	})

	it("refreshes an existing pending invite for the same email instead of inserting another", async () => {
		const service = secretaryService(createService())
		const existing = inviteRow({ expiresAt: new Date("2020-01-01T00:00:00.000Z") })
		mockCreateLookups({ pendingInvite: [existing] })
		const { inserted, updated } = mockInviteTransaction(inviteRow())

		await service.createSecretary(
			{ name: "Case Secretary", email: "secretary@firm.ph" },
			subOrgAdminCtx.userId,
			subOrgAdminCtx
		)

		expect(updated).toContainEqual({
			table: secretaryInvites,
			values: expect.objectContaining({ subOrgId: "firm-sub-org-1", name: "Case Secretary" }),
		})
		expect(inserted.some(entry => entry.table === secretaryInvites)).toBe(false)
	})

	it("rejects an email that already has an account", async () => {
		const service = secretaryService(createService())
		mockCreateLookups({ existingUser: [{ id: "existing-user", deletedAt: null }] })

		await expect(
			service.createSecretary(
				{ name: "Case Secretary", email: "Secretary@Firm.PH" },
				subOrgAdminCtx.userId,
				subOrgAdminCtx
			)
		).rejects.toBeInstanceOf(BadRequestException)
		expect(dbMock.transaction).not.toHaveBeenCalled()
		expect(emailMock.sendTransactional).not.toHaveBeenCalled()
	})

	it("rejects an email reserved for a sub-org admin invite", async () => {
		const service = secretaryService(createService())
		mockCreateLookups({ adminInvite: [{ id: "admin-invite-1" }] })

		await expect(
			service.createSecretary(
				{ name: "Case Secretary", email: "secretary@firm.ph" },
				subOrgAdminCtx.userId,
				subOrgAdminCtx
			)
		).rejects.toThrow("reserved for a sub-organization admin")
		expect(dbMock.transaction).not.toHaveBeenCalled()
	})

	it("rejects an email with an unexpired invite from another sub-org", async () => {
		const service = secretaryService(createService())
		mockCreateLookups({ pendingInvite: [inviteRow({ subOrgId: "other-sub-org" })] })

		await expect(
			service.createSecretary(
				{ name: "Case Secretary", email: "secretary@firm.ph" },
				subOrgAdminCtx.userId,
				subOrgAdminCtx
			)
		).rejects.toThrow("pending secretary invite from another sub-organization")
		expect(dbMock.transaction).not.toHaveBeenCalled()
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

	it("returns 403 on secretary logs for anyone but a sub-org admin", async () => {
		const service = createService()
		for (const role of ["super_admin", "admin", "secretary", "enp", "client"]) {
			await expect(
				service.listSecretaryLogs({ page: 1, limit: 25 }, { ...subOrgAdminCtx, role })
			).rejects.toBeInstanceOf(ForbiddenException)
		}
		await expect(service.listSecretaryLogs({ page: 1, limit: 25 }, null)).rejects.toBeInstanceOf(
			ForbiddenException
		)
		expect(dbMock.select).not.toHaveBeenCalled()
	})

	it("rejects secretary creation when sub-org admin has no firm organization", async () => {
		const service = secretaryService(createService())
		// owned-firm fallback lookup returns empty
		dbMock.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					orderBy: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([]),
					}),
				}),
			}),
		})

		await expect(
			service.createSecretary(
				{ name: "Case Secretary", email: "secretary@firm.ph" },
				subOrgAdminCtx.userId,
				{
					...subOrgAdminCtx,
					activeContext: "personal",
					activeSubOrgId: null,
					availableContexts: { personal: true, firm: null },
					subOrgIds: [],
					adminSubOrgIds: [],
				}
			)
		).rejects.toThrow("Secretary management requires a law firm organization")
	})

	it("scopes secretaries to the firm when personal and firm are both in subOrgIds", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						innerJoin: jest.fn().mockReturnValue({
							where: jest.fn().mockReturnValue({
								orderBy: jest.fn().mockResolvedValue([]),
							}),
						}),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockResolvedValue([]),
				}),
			})
			.mockReturnValueOnce(selectLimit([{ name: "Firm One" }]))
			.mockReturnValueOnce(selectCoverage(0))

		const listed = await service.listSecretaries({
			...subOrgAdminCtx,
			subOrgIds: ["personal-sub-org-1", "firm-sub-org-1"],
		})

		expect(listed).toEqual([])
		expect(dbMock.select).toHaveBeenCalled()
	})

	it("lists claimed secretaries and pending invites for the sub-org admin's sub-org", async () => {
		const service = secretaryService(createService())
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
										kind: "enp",
									},
								]),
							}),
						}),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest
						.fn()
						.mockResolvedValue([
							inviteRow({ id: "invite-2", email: "new@firm.ph", name: "New Secretary" }),
						]),
				}),
			})
			.mockReturnValueOnce(selectLimit([{ name: "Firm One" }]))
			.mockReturnValueOnce(selectCoverage(2))

		const listed = await service.listSecretaries(subOrgAdminCtx)

		expect(listed).toHaveLength(2)
		expect(listed).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					id: "secretary-1",
					invitePending: false,
					subOrgName: "Firm One",
					coveredEnpCount: 2,
				}),
				expect.objectContaining({
					id: "invite-2",
					email: "new@firm.ph",
					invitePending: true,
					subOrgName: "Firm One",
					coveredEnpCount: 2,
				}),
			])
		)
	})

	it("revokes a pending invite in the sub-org instead of deactivating a user", async () => {
		const service = secretaryService(createService())
		dbMock.select.mockReturnValueOnce(selectLimit([{ id: "invite-1", email: "secretary@firm.ph" }]))
		const updates: unknown[] = []
		const tx = {
			update: jest.fn((table: unknown) => {
				updates.push(table)
				return { set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }) }
			}),
			insert: jest.fn().mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) }),
		}
		dbMock.transaction.mockImplementationOnce(async (cb: (t: typeof tx) => unknown) => cb(tx))

		await expect(
			service.deactivateSecretary("invite-1", subOrgAdminCtx.userId, subOrgAdminCtx)
		).resolves.toEqual({ ok: true })
		expect(updates).toEqual([secretaryInvites])
		expect(tx.insert).toHaveBeenCalledWith(auditEvents)
	})

	it("deactivates a claimed secretary only when they belong to the sub-org admin's sub-org", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce(selectLimit([]))
			.mockReturnValueOnce(selectLimit([{ id: "membership-1" }]))
			.mockReturnValueOnce(
				selectLimit([userRow({ id: "secretary-1", platformRole: "secretary", deletedAt: null })])
			)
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
})
describe("AdminService.deriveAppRole", () => {
	const svc = Object.create(AdminService.prototype) as unknown as {
		deriveAppRole: (p: string, enp: unknown, hasClient: boolean) => string
	}
	const done = new Date("2026-01-01")

	it("returns enp only for an approved commission certificate", () => {
		expect(
			svc.deriveAppRole(
				"none",
				{ commissionCertificateStatus: "approved", courseCompletedAt: done },
				false
			)
		).toBe("enp")
	})
	it("returns lawyer when the course is done but commission is not approved", () => {
		for (const s of ["none", "pending", "rejected"]) {
			expect(
				svc.deriveAppRole(
					"none",
					{ commissionCertificateStatus: s, courseCompletedAt: done },
					false
				)
			).toBe("lawyer")
		}
	})
	it("returns client when no course and no approval", () => {
		expect(
			svc.deriveAppRole(
				"none",
				{ commissionCertificateStatus: "none", courseCompletedAt: null },
				true
			)
		).toBe("client")
		expect(svc.deriveAppRole("none", null, true)).toBe("client")
	})
	it("keeps platform roles", () => {
		expect(
			svc.deriveAppRole(
				"super_admin",
				{ commissionCertificateStatus: "approved", courseCompletedAt: done },
				false
			)
		).toBe("super_admin")
	})
})

describe("AdminService.listUsers deletedAt filter", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		dbMock.select.mockReset()
	})

	async function deletedAtClause(input: Parameters<AdminService["listUsers"]>[0]) {
		const service = createService()
		const wheres = captureListUsersWheres()
		await service.listUsers(input, null)
		const clause = wheres[0]
		return { clause, sql: sqlInspection(clause) }
	}

	it("keeps active accounts on isNull(users.deletedAt) when accountStatus is active", async () => {
		const { sql } = await deletedAtClause({ accountStatus: "active", includeDeleted: true })
		expect(sql.text).toContain("deleted_at")
		expect(sql.text).toContain(" is null)")
		expect(sql.text).not.toContain(" is not null)")
	})

	it("keeps the omitted and includeDeleted:false fallback on isNull(users.deletedAt)", async () => {
		const omitted = await deletedAtClause({})
		const explicit = await deletedAtClause({ includeDeleted: false })
		for (const sql of [omitted.sql, explicit.sql]) {
			expect(sql.text).toContain("deleted_at")
			expect(sql.text).toContain(" is null)")
			expect(sql.text).not.toContain(" is not null)")
		}
	})

	it("filters deactivated accounts with isNotNull(users.deletedAt)", async () => {
		const { sql } = await deletedAtClause({ accountStatus: "deactivated" })
		expect(sql.text).toContain("deleted_at")
		expect(sql.text).toContain(" is not null)")
		expect(sql.text).not.toContain(" is null)")
	})

	it("adds no deletedAt predicate for accountStatus all or includeDeleted without accountStatus", async () => {
		const all = await deletedAtClause({ accountStatus: "all" })
		const legacy = await deletedAtClause({ includeDeleted: true })
		expect(all.clause).toBeUndefined()
		expect(legacy.clause).toBeUndefined()
	})

	it("keeps search, role, and a JS Date preset beside the active deletedAt filter", async () => {
		const { sql } = await deletedAtClause({
			accountStatus: "active",
			role: "client",
			search: "ada@example.com",
			createdAtPreset: "7d",
		})
		expect(sql.text).toContain("deleted_at")
		expect(sql.text).toContain(" is null)")
		expect(sql.text).toContain("platform_role")
		expect(sql.strings).toContain("%ada@example.com%")
		expect(sql.dates).toHaveLength(1)
		expect(sql.dates[0]).toBeInstanceOf(Date)
		expect(sql.text).not.toContain("now()")
	})
})

describe("AdminService.buildAdminUserSummary", () => {
	it("excludes deactivated ENPs and clients from active role counts", () => {
		const svc = Object.create(AdminService.prototype) as unknown as {
			buildAdminUserSummary: (rows: Array<Record<string, unknown>>) => AdminUserSummary
		}
		const courseCompletedAt = new Date("2026-01-01T00:00:00.000Z")
		const enp = {
			identityStatus: "verified",
			certificateStatus: "certified",
			certificateId: "QLRN-1",
			certificateFileObjectId: null,
			courseCompletedAt,
			commissionCertificateStatus: "approved",
			scCommissionStatus: null,
			scCommissionStatusAdminOverride: false,
		} as never

		const summary = svc.buildAdminUserSummary([
			{ user: userRow({ id: "active-enp" }), enp, client: null, subOrgName: null },
			{
				user: userRow({ id: "deactivated-enp", deletedAt: new Date() }),
				enp,
				client: null,
				subOrgName: null,
			},
			{
				user: userRow({ id: "deactivated-client", deletedAt: new Date() }),
				enp: null,
				client: {} as never,
				subOrgName: null,
			},
		])

		expect(summary).toMatchObject({
			total: 3,
			active: 1,
			deactivated: 2,
			enps: 1,
			lawyers: 0,
			clients: 0,
		})
	})
})

describe("AdminService.toAdminUser identityStatus", () => {
	it("shows client KYC as verified when there is no ENP profile", () => {
		const svc = Object.create(AdminService.prototype) as unknown as {
			toAdminUser: (row: Record<string, unknown>) => AdminUser
			deriveAppRole: AdminService["deriveAppRole"]
			accountRoleOf: AdminService["accountRoleOf"]
		}
		// Bracket access reaches the private helpers this unit test exercises.
		svc.deriveAppRole = AdminService.prototype["deriveAppRole"]
		svc.accountRoleOf = AdminService.prototype["accountRoleOf"]

		const dto = svc.toAdminUser({
			user: userRow({ id: "client-1", platformRole: "none" }),
			enp: null,
			client: { identityStatus: "verified", phoneE164: "+639171111111" },
			subOrgName: null,
		})

		expect(dto.identityStatus).toBe("verified")
		expect(dto.role).toBe("client")
	})
})
