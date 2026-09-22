import { ForbiddenException } from "@nestjs/common"

import { adobeSignSubOrgCredentials } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { decryptEnvelopeString, encryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

import { AdminService } from "./admin.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
	},
}))

// Mirrors every sibling spec in this codebase (see admin.service.spec.ts,
// resolve-adobe-sign-credentials.spec.ts): the real env.config.ts loads
// @t3-oss/env-core and validates required server env vars at module load
// time, which both fails to parse under ts-jest and throws outside a real
// runtime. Mock it to a plain, mutable object so tests can set
// DATA_ENCRYPTION_KEY directly.
jest.mock("@/config/env.config", () => ({
	env: {
		DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
	},
	publicAppUrl: () => "https://app.test",
	doconchainOrgEmailFallback: () => null,
}))

// admin.service.ts also imports these at module scope; mocked here for the
// same reason as env.config above (parse/runtime failures unrelated to the
// code under test) — mirrors admin.service.spec.ts's existing setup.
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

function mockSelectRows(rows: unknown[]) {
	const query = { from: jest.fn(), where: jest.fn(), limit: jest.fn().mockResolvedValue(rows) }
	query.from.mockReturnValue(query)
	query.where.mockReturnValue(query)
	;(db.select as jest.Mock).mockReturnValue(query)
	return query
}

function mockInsert() {
	const values = jest.fn()
	const onConflictDoUpdate = jest.fn().mockResolvedValue(undefined)
	values.mockReturnValue({ onConflictDoUpdate })
	;(db.insert as jest.Mock).mockReturnValue({ values })
	return { values, onConflictDoUpdate }
}

function createService(): AdminService {
	// Minimal constructor stub — AdminService's real constructor takes many injected
	// services; for these tests only db-backed credential methods are exercised, so
	// cast an empty object and rely on the real class's own credential methods.
	return Object.create(AdminService.prototype) as AdminService
}

describe("AdminService Adobe Sign sub-org credentials", () => {
	const DATA_KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="

	beforeEach(() => {
		jest.clearAllMocks()
		;(env as { DATA_ENCRYPTION_KEY?: string }).DATA_ENCRYPTION_KEY = DATA_KEY
	})

	it("getAdobeSignSubOrgCredentials returns not-connected when no row exists", async () => {
		mockSelectRows([])
		const service = createService()
		await expect(service.getAdobeSignSubOrgCredentials("firm-org-1")).resolves.toEqual({
			subOrgId: "firm-org-1",
			oauthClientId: null,
			oauthClientSecretMasked: null,
			hasOauthClientSecret: false,
			apiBaseUrl: null,
			isConnected: false,
		})
	})

	it("getAdobeSignSubOrgCredentials rejects a sub_org_admin reading another tenant's sub-org", async () => {
		mockSelectRows([])
		const service = createService()
		await expect(
			service.getAdobeSignSubOrgCredentials("firm-org-B", {
				userId: "tenant-a-admin",
				sessionId: "session-1",
				role: "sub_org_admin",
				subOrgIds: ["firm-org-A"],
				complianceAuditAccess: false,
				activeContext: "personal",
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
			})
		).rejects.toThrow(ForbiddenException)
		expect(db.select).not.toHaveBeenCalled()
	})

	it("getAdobeSignSubOrgCredentials allows a sub_org_admin reading their own sub-org", async () => {
		mockSelectRows([])
		const service = createService()
		await expect(
			service.getAdobeSignSubOrgCredentials("firm-org-A", {
				userId: "tenant-a-admin",
				sessionId: "session-1",
				role: "sub_org_admin",
				subOrgIds: ["firm-org-A"],
				complianceAuditAccess: false,
				activeContext: "personal",
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
			})
		).resolves.toMatchObject({ subOrgId: "firm-org-A", isConnected: false })
	})

	it("getAdobeSignSubOrgCredentials reports isConnected once a refresh token is stored", async () => {
		mockSelectRows([
			{
				subOrgId: "firm-org-1",
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-secret", DATA_KEY),
				oauthRefreshTokenEncrypted: encryptEnvelopeString("firm-refresh", DATA_KEY),
				apiBaseUrl: "https://api.na1.adobesign.com",
				clientSecretLast4: "cret",
			},
		])
		const service = createService()
		await expect(service.getAdobeSignSubOrgCredentials("firm-org-1")).resolves.toEqual({
			subOrgId: "firm-org-1",
			oauthClientId: "firm-client-id",
			oauthClientSecretMasked: "...cret",
			hasOauthClientSecret: true,
			apiBaseUrl: "https://api.na1.adobesign.com",
			isConnected: true,
		})
	})

	it("saveAdobeSignSubOrgCredentials persists an encrypted secret and never returns it raw", async () => {
		const { values } = mockInsert()
		// saveAdobeSignSubOrgCredentials re-reads the persisted row at the end via
		// getAdobeSignSubOrgCredentials -> findAdobeSignCredentialRow (a second
		// db.select call). jest.clearAllMocks() in beforeEach only clears call
		// history, not a previously configured mockReturnValue, so db.select must be
		// explicitly (re)configured here rather than relying on nothing being set —
		// otherwise it would silently reuse whatever the previous test's
		// mockSelectRows call left behind. This row reflects what was just "saved":
		// no refresh token yet, so isConnected is honestly false from the mocked row.
		mockSelectRows([
			{
				subOrgId: "firm-org-1",
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-secret-1234", DATA_KEY),
				oauthRefreshTokenEncrypted: null,
				apiBaseUrl: "https://api.na1.adobesign.com",
				clientSecretLast4: "1234",
			},
		])
		const service = createService()
		const result = await service.saveAdobeSignSubOrgCredentials(
			{
				subOrgId: "firm-org-1",
				oauthClientId: "firm-client-id",
				oauthClientSecret: "firm-secret-1234",
				apiBaseUrl: "https://api.na1.adobesign.com",
			},
			"admin-user-1"
		)

		const persisted = values.mock.calls[0]?.[0] as {
			oauthClientSecretEncrypted: string
			clientSecretLast4: string
		}
		expect(isEnvelopeEncrypted(persisted.oauthClientSecretEncrypted)).toBe(true)
		expect(persisted.oauthClientSecretEncrypted).not.toContain("firm-secret-1234")
		expect(persisted.clientSecretLast4).toBe("1234")
		expect(result).toMatchObject({
			subOrgId: "firm-org-1",
			oauthClientId: "firm-client-id",
			oauthClientSecretMasked: "...1234",
			hasOauthClientSecret: true,
			apiBaseUrl: "https://api.na1.adobesign.com",
			isConnected: false,
		})
		expect(result).not.toHaveProperty("oauthClientSecret")
	})

	it("saveAdobeSignSubOrgCredentials leaves an existing refresh token untouched on save", async () => {
		const { values } = mockInsert()
		// saveAdobeSignSubOrgCredentials now re-reads the persisted row via
		// getAdobeSignSubOrgCredentials -> findAdobeSignCredentialRow, so the mocked
		// db.select must return a row reflecting what was just "saved" — including
		// a pre-existing oauthRefreshTokenEncrypted, proving the save path no longer
		// nulls it out.
		mockSelectRows([
			{
				subOrgId: "firm-org-1",
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-secret-1234", DATA_KEY),
				oauthRefreshTokenEncrypted: encryptEnvelopeString("existing-refresh-token", DATA_KEY),
				apiBaseUrl: "https://api.na1.adobesign.com",
				clientSecretLast4: "1234",
			},
		])
		const service = createService()
		const result = await service.saveAdobeSignSubOrgCredentials(
			{
				subOrgId: "firm-org-1",
				oauthClientId: "firm-client-id",
				oauthClientSecret: "firm-secret-1234",
				apiBaseUrl: "https://api.na1.adobesign.com",
			},
			"admin-user-1"
		)

		const persisted = values.mock.calls[0]?.[0] as Record<string, unknown>
		expect(persisted).not.toHaveProperty("oauthRefreshTokenEncrypted")
		expect(result).toMatchObject({ isConnected: true })
	})

	it("revealAdobeSignSubOrgSecret returns the decrypted secret and audit-logs without the raw value", async () => {
		mockSelectRows([
			{
				subOrgId: "firm-org-1",
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-secret-1234", DATA_KEY),
			},
		])
		const insertAudit = jest.fn().mockResolvedValue(undefined)
		const service = createService()
		;(service as unknown as { insertAudit: typeof insertAudit }).insertAudit = insertAudit

		const result = await service.revealAdobeSignSubOrgSecret(
			{ subOrgId: "firm-org-1" },
			"admin-user-1"
		)

		expect(result).toEqual({
			subOrgId: "firm-org-1",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-secret-1234",
		})
		expect(insertAudit).toHaveBeenCalledWith(
			"admin-user-1",
			"admin_adobe_sign_sub_org_secret_revealed",
			"adobe_sign_sub_org_credentials",
			"firm-org-1",
			expect.not.objectContaining({ oauthClientSecret: expect.anything() })
		)
	})
})
