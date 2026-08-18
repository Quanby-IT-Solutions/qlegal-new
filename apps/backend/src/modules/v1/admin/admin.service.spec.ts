import { BadRequestException, ForbiddenException } from "@nestjs/common"

import {
	accounts,
	auditEvents,
	doconchainSubOrgCredentials,
	enpProfiles,
	secretaryEnpAssignments,
	secretarySubOrgMemberships,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { encryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { AdminService } from "@/modules/v1/admin/admin.service"

jest.mock("@/config/env.config", () => ({
	env: {
		DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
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

jest.mock("better-auth/crypto", () => ({
	hashPassword: jest.fn().mockResolvedValue("hashed-secretary-password"),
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

const { hashPassword } = jest.requireMock("better-auth/crypto") as {
	hashPassword: jest.Mock
}

const emailMock = {
	sendTransactional: jest.fn().mockResolvedValue(undefined),
}

function createService(dc: Partial<DoconchainAdapterMock> = {}): AdminService {
	const adapter = {
		fetchSubOrganizations: jest.fn(),
		fetchSubOrganizationTypes: jest.fn(),
		fetchParentOrganizationOverview: jest.fn(),
		createSubOrganization: jest.fn(),
		fetchSubOrganizationMembers: jest.fn(),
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
		{ attachExistingEnpByEmail: jest.fn() } as never
	)
}

type DoconchainAdapterMock = {
	fetchSubOrganizations: jest.Mock
	fetchSubOrganizationTypes: jest.Mock
	fetchParentOrganizationOverview: jest.Mock
	createSubOrganization: jest.Mock
	fetchSubOrganizationMembers: jest.Mock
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

function mockSelectWhereOrderRows(rows: unknown[]) {
	const orderBy = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ orderBy })
	const from = jest.fn().mockReturnValue({ where })
	dbMock.select.mockReturnValue({ from })
	return { from, orderBy, where }
}

type SecretaryService = AdminService & {
	listSecretaries: (ctx?: typeof tenantCtx | null) => Promise<Array<Record<string, unknown>>>
	createSecretary: (
		input: { name: string; email: string },
		actorUserId: string,
		ctx?: typeof tenantCtx | null
	) => Promise<Record<string, unknown>>
	assignSecretaryEnp: (
		input: { secretaryUserId: string; enpUserId: string },
		actorUserId: string,
		ctx?: typeof tenantCtx | null
	) => Promise<Record<string, unknown>>
	unassignSecretaryEnp: (
		input: { secretaryUserId: string; enpUserId: string },
		actorUserId: string,
		ctx?: typeof tenantCtx | null
	) => Promise<{ ok: true }>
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
		termsAcceptedAt: null,
		emailMfaEnabled: false,
		deletedAt: null,
		createdAt: now,
		updatedAt: now,
		...overrides,
	}
}

function enpRow(
	overrides: Partial<typeof enpProfiles.$inferSelect> = {}
): typeof enpProfiles.$inferSelect {
	const now = new Date("2026-08-17T00:00:00.000Z")
	return {
		userId: "enp-1",
		subOrgId: "sub-org-1",
		prefix: null,
		firstName: "Elena",
		middleName: "",
		lastName: "Notary",
		suffix: null,
		phoneE164: null,
		rollNo: null,
		rollDate: null,
		npnCommissionNo: null,
		commissionValidUntil: null,
		commissionExpiryNoticeDismissals: [],
		commissionExpiryNoticeSnoozeUntil: null,
		scCommissionStatus: null,
		scCommissionStatusSyncedAt: null,
		scCommissionStatusAdminOverride: false,
		ptrNo: null,
		ptrLocation: null,
		ptrDate: null,
		ibpNo: null,
		ibpDate: null,
		mcleNo: null,
		mclePeriod: null,
		mcleDate: null,
		notaryAddress: null,
		homeStreet: null,
		barangay: null,
		cityProvince: null,
		identityStatus: "verified",
		identityVerifiedAt: now,
		identityLastExpiredAt: null,
		governmentIdValidUntil: null,
		governmentIdExpiryNoticeDismissals: [],
		governmentIdExpiryNoticeSnoozeUntil: null,
		latestHypervergeTxnId: null,
		certificateStatus: "certified",
		certificateId: "QL-ENP-1",
		certificateFileObjectId: null,
		retakeCount: 0,
		directoryBaseFeePhp: 500,
		directorySpecializations: [],
		directoryOfferedModes: ["remote", "in_person", "hybrid"],
		bookingInviteTokenHash: null,
		bookingInviteExpiresAt: null,
		kycSkippedAt: null,
		courseCompletedAt: null,
		createdAt: now,
		updatedAt: now,
		...overrides,
	}
}

function assignmentRow(
	overrides: Partial<typeof secretaryEnpAssignments.$inferSelect> = {}
): typeof secretaryEnpAssignments.$inferSelect {
	const now = new Date("2026-08-17T00:00:00.000Z")
	return {
		id: "assignment-1",
		secretaryUserId: "secretary-1",
		enpUserId: "enp-1",
		createdByUserId: "admin-1",
		deactivatedByUserId: null,
		deactivatedAt: null,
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

const subOrgAdminCtx = {
	userId: "sub-org-admin-1",
	sessionId: "session-1",
	role: "sub_org_admin",
	subOrgIds: ["firm-sub-org-1"],
	complianceAuditAccess: false,
} satisfies QlegalSessionContext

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
			}))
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
		expect(tx.update).not.toHaveBeenCalledWith(secretaryEnpAssignments)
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

	it.skip("links secretary creation to the tenant sub-organization", async () => {
		const service = secretaryService(createService())
		mockSelectWhereLimitRows([])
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
			"sub-admin-1",
			tenantCtx
		)

		expect(created).toMatchObject({ id: "secretary-tenant-1", role: "secretary" })
		expect(insertedTables).toContain(secretarySubOrgMemberships)
		expect(insertedValues).toContainEqual([
			expect.objectContaining({
				secretaryUserId: "secretary-tenant-1",
				subOrgId: "firm-org-1",
				createdByUserId: "sub-admin-1",
			}),
		])
	})

	it.skip("lists secretaries with active ENP assignment details", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						orderBy: jest.fn().mockResolvedValue([
							userRow({
								id: "secretary-1",
								name: "Case Secretary",
								email: "secretary@firm.ph",
								platformRole: "secretary",
							}),
						]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockResolvedValue([
							{
								assignment: assignmentRow({
									id: "assignment-1",
									secretaryUserId: "secretary-1",
									enpUserId: "enp-1",
								}),
								enp: userRow({
									id: "enp-1",
									name: "Elena Notary",
									email: "enp@firm.ph",
								}),
							},
						]),
					}),
				}),
			})

		const listed = await service.listSecretaries()

		expect(listed).toEqual([
			expect.objectContaining({
				id: "secretary-1",
				activeAssignmentCount: 1,
				assignments: [
					{
						id: "assignment-1",
						secretaryUserId: "secretary-1",
						enpUserId: "enp-1",
						enpName: "Elena Notary",
						enpEmail: "enp@firm.ph",
						active: true,
						createdAt: "2026-08-17T00:00:00.000Z",
						deactivatedAt: null,
					},
				],
			}),
		])
		expect(listed[0]).not.toHaveProperty("temporaryPassword")
	})

	it("lists assignable ENPs with active assigned secretary ids", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						leftJoin: jest.fn().mockReturnValue({
							where: jest.fn().mockReturnValue({
								orderBy: jest.fn().mockResolvedValue([
									{
										user: userRow({
											id: "enp-1",
											name: "Elena Notary",
											email: "enp@firm.ph",
										}),
										enp: enpRow({
											userId: "enp-1",
											certificateStatus: "certified",
											scCommissionStatus: "active",
										}),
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
					where: jest.fn().mockResolvedValue([
						assignmentRow({
							id: "assignment-1",
							secretaryUserId: "secretary-1",
							enpUserId: "enp-1",
						}),
						assignmentRow({
							id: "assignment-2",
							secretaryUserId: "secretary-2",
							enpUserId: "enp-1",
						}),
					]),
				}),
			})

		const result = await service.listSecretaryAssignableEnps()

		expect(result).toEqual([
			{
				id: "enp-1",
				email: "enp@firm.ph",
				name: "Elena Notary",
				certificateStatus: "active",
				scCommissionStatus: "active",
				subOrgName: "Firm One",
				assignedSecretaryIds: ["secretary-1", "secretary-2"],
			},
		])
	})

	it("rejects assigning an ENP to a user who is not an active secretary", async () => {
		const service = secretaryService(createService())
		mockSelectWhereLimitRows([userRow({ id: "user-1", platformRole: "admin" })])

		await expect(
			service.assignSecretaryEnp({ secretaryUserId: "user-1", enpUserId: "enp-1" }, "admin-user-1")
		).rejects.toBeInstanceOf(BadRequestException)
	})

	it("rejects assigning a secretary to a non-eligible ENP", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([
							userRow({
								id: "secretary-1",
								platformRole: "secretary",
							}),
						]),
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

		await expect(
			service.assignSecretaryEnp(
				{ secretaryUserId: "secretary-1", enpUserId: "not-enp-1" },
				"admin-user-1"
			)
		).rejects.toBeInstanceOf(BadRequestException)
	})

	it("forbids tenant admins from assigning secretaries outside their sub-org", async () => {
		const service = secretaryService(createService())
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([
							userRow({
								id: "secretary-1",
								platformRole: "secretary",
							}),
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

		await expect(
			service.assignSecretaryEnp(
				{ secretaryUserId: "secretary-1", enpUserId: "enp-1" },
				"sub-admin-1",
				tenantCtx
			)
		).rejects.toBeInstanceOf(ForbiddenException)
	})

	it("returns the existing active assignment without auditing an idempotent assign", async () => {
		const service = secretaryService(createService())
		const existing = assignmentRow()
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([
							userRow({
								id: "secretary-1",
								name: "Case Secretary",
								email: "secretary@firm.ph",
								platformRole: "secretary",
							}),
						]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({
							limit: jest.fn().mockResolvedValue([
								{
									user: userRow({
										id: "enp-1",
										name: "Elena Notary",
										email: "enp@firm.ph",
									}),
									enp: enpRow(),
								},
							]),
						}),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([existing]),
					}),
				}),
			})

		const result = await service.assignSecretaryEnp(
			{ secretaryUserId: "secretary-1", enpUserId: "enp-1" },
			"admin-user-1"
		)

		expect(result).toMatchObject({ id: "assignment-1", active: true })
		expect(dbMock.insert).not.toHaveBeenCalled()
	})

	it("creates a secretary assignment and audit event in one transaction", async () => {
		const service = secretaryService(createService())
		const created = assignmentRow({ id: "assignment-created" })
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([
							userRow({
								id: "secretary-1",
								name: "Case Secretary",
								email: "secretary@firm.ph",
								platformRole: "secretary",
							}),
						]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({
							limit: jest.fn().mockResolvedValue([
								{
									user: userRow({
										id: "enp-1",
										name: "Elena Notary",
										email: "enp@firm.ph",
									}),
									enp: enpRow(),
								},
							]),
						}),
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

		const globalReturning = jest.fn().mockResolvedValue([created])
		dbMock.insert.mockReturnValue({
			values: jest.fn().mockReturnValue({ returning: globalReturning }),
		})
		const txInsert = jest.fn((table: unknown) => ({
			values: jest.fn(() => {
				if (table === secretaryEnpAssignments) {
					return { returning: jest.fn().mockResolvedValue([created]) }
				}
				return Promise.resolve(undefined)
			}),
		}))
		const tx = { insert: txInsert }
		dbMock.transaction.mockImplementationOnce(async (cb: (t: typeof tx) => unknown) => cb(tx))

		const result = await service.assignSecretaryEnp(
			{ secretaryUserId: "secretary-1", enpUserId: "enp-1" },
			"admin-user-1"
		)

		expect(result).toMatchObject({ id: "assignment-created", active: true })
		expect(dbMock.transaction).toHaveBeenCalledTimes(1)
		expect(txInsert).toHaveBeenCalledWith(secretaryEnpAssignments)
		expect(txInsert).toHaveBeenCalledWith(auditEvents)
	})

	it("returns the existing active assignment when a concurrent assign hits the active-pair unique index", async () => {
		const service = secretaryService(createService())
		const existing = assignmentRow({ id: "assignment-existing" })
		const uniqueViolation = Object.assign(
			new Error("duplicate key value violates unique constraint"),
			{
				code: "23505",
				constraint: "secretary_enp_assignments_active_pair_uidx",
			}
		)
		dbMock.select
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([
							userRow({
								id: "secretary-1",
								name: "Case Secretary",
								email: "secretary@firm.ph",
								platformRole: "secretary",
							}),
						]),
					}),
				}),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({
							limit: jest.fn().mockResolvedValue([
								{
									user: userRow({
										id: "enp-1",
										name: "Elena Notary",
										email: "enp@firm.ph",
									}),
									enp: enpRow(),
								},
							]),
						}),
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
						limit: jest.fn().mockResolvedValue([existing]),
					}),
				}),
			})

		dbMock.insert.mockReturnValue({
			values: jest
				.fn()
				.mockReturnValue({ returning: jest.fn().mockRejectedValue(uniqueViolation) }),
		})
		dbMock.transaction.mockRejectedValueOnce(uniqueViolation)

		const result = await service.assignSecretaryEnp(
			{ secretaryUserId: "secretary-1", enpUserId: "enp-1" },
			"admin-user-1"
		)

		expect(result).toMatchObject({ id: "assignment-existing", active: true })
		expect(dbMock.insert).not.toHaveBeenCalledWith(auditEvents)
	})

	it("does not audit or write when unassign has no active assignment", async () => {
		const service = secretaryService(createService())
		mockSelectWhereLimitRows([])

		await expect(
			service.unassignSecretaryEnp(
				{ secretaryUserId: "secretary-1", enpUserId: "enp-1" },
				"admin-user-1"
			)
		).resolves.toEqual({ ok: true })

		expect(dbMock.update).not.toHaveBeenCalled()
		expect(dbMock.insert).not.toHaveBeenCalled()
	})

	it("deactivates a secretary assignment and writes its audit event in one transaction", async () => {
		const service = secretaryService(createService())
		const existing = assignmentRow({ id: "assignment-1" })
		mockSelectWhereLimitRows([existing])
		const globalSet = jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) })
		dbMock.update.mockReturnValue({ set: globalSet })
		dbMock.insert.mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) })

		const txSet = jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) })
		const tx = {
			update: jest.fn().mockReturnValue({ set: txSet }),
			insert: jest.fn().mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) }),
		}
		dbMock.transaction.mockImplementationOnce(async (cb: (t: typeof tx) => unknown) => cb(tx))

		await expect(
			service.unassignSecretaryEnp(
				{ secretaryUserId: "secretary-1", enpUserId: "enp-1" },
				"admin-user-1"
			)
		).resolves.toEqual({ ok: true })

		expect(dbMock.transaction).toHaveBeenCalledTimes(1)
		expect(tx.update).toHaveBeenCalledWith(secretaryEnpAssignments)
		expect(tx.insert).toHaveBeenCalledWith(auditEvents)
	})

	it.skip("soft-deletes a secretary and deactivates active assignments in one transaction", async () => {
		const service = secretaryService(createService())
		mockSelectWhereLimitRows([
			userRow({
				id: "secretary-1",
				platformRole: "secretary",
				deletedAt: null,
			}),
		])
		const updateWhere = jest.fn().mockResolvedValue(undefined)
		const set = jest.fn().mockReturnValue({ where: updateWhere })
		const tx = {
			update: jest.fn().mockReturnValue({ set }),
			insert: jest.fn().mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) }),
		}
		dbMock.transaction.mockImplementationOnce(async (cb: (t: typeof tx) => unknown) => cb(tx))

		await expect(service.deactivateSecretary("secretary-1", "admin-user-1")).resolves.toEqual({
			ok: true,
		})

		expect(tx.update).toHaveBeenCalledWith(users)
		expect(tx.update).toHaveBeenCalledWith(secretaryEnpAssignments)
		expect(tx.insert).toHaveBeenCalledWith(auditEvents)
	})
})
