import { db } from "@/common/database/database.client"
import { encryptEnvelopeString } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

import {
	decryptStoredAdobeSignSecret,
	parentAdobeSignApiCredentialsFromEnv,
	persistAdobeSignSubOrgRefreshToken,
	resolveAdobeSignCredentialsForEmail,
	resolveAdobeSignCredentialsForSubOrg,
} from "./resolve-adobe-sign-credentials"

const DATA_KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="

jest.mock("@/config/env.config", () => ({
	env: {
		ADOBE_SIGN_OAUTH_CLIENT_ID: "parent-client-id",
		ADOBE_SIGN_OAUTH_CLIENT_SECRET: "parent-client-secret",
		ADOBE_SIGN_OAUTH_REFRESH_TOKEN: "parent-refresh-token",
		ADOBE_SIGN_API_BASE_URL: "https://api.sg1.adobesign.com",
		DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
	},
}))

jest.mock("@repo/db/schema", () => ({
	users: { id: "users.id", email: "users.email", deletedAt: "users.deleted_at" },
	enpProfiles: { userId: "enp_profiles.user_id", subOrgId: "enp_profiles.sub_org_id" },
	adobeSignSubOrgCredentials: {
		subOrgId: "adobe_sign_sub_org_credentials.sub_org_id",
		oauthClientId: "adobe_sign_sub_org_credentials.oauth_client_id",
		oauthClientSecretEncrypted: "adobe_sign_sub_org_credentials.oauth_client_secret_encrypted",
		oauthRefreshTokenEncrypted: "adobe_sign_sub_org_credentials.oauth_refresh_token_encrypted",
		apiBaseUrl: "adobe_sign_sub_org_credentials.api_base_url",
	},
	auditEvents: { id: "audit_events.id" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
		insert: jest.fn(),
	},
}))

function mockCredentialQuery(rows: unknown[]) {
	const query = {
		from: jest.fn(),
		innerJoin: jest.fn(),
		where: jest.fn(),
		limit: jest.fn().mockResolvedValue(rows),
	}
	query.from.mockReturnValue(query)
	query.innerJoin.mockReturnValue(query)
	query.where.mockReturnValue(query)
	;(db.select as jest.Mock).mockReturnValue(query)
	return query
}

describe("resolveAdobeSignCredentialsForEmail", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		env.ADOBE_SIGN_OAUTH_CLIENT_ID = "parent-client-id"
		env.ADOBE_SIGN_OAUTH_CLIENT_SECRET = "parent-client-secret"
		env.ADOBE_SIGN_OAUTH_REFRESH_TOKEN = "parent-refresh-token"
		env.ADOBE_SIGN_API_BASE_URL = "https://api.sg1.adobesign.com"
		env.DATA_ENCRYPTION_KEY = DATA_KEY
	})

	it("returns parent env credentials when forced", async () => {
		await expect(
			resolveAdobeSignCredentialsForEmail("enp@firm.test", { forceParent: true })
		).resolves.toEqual({
			source: "parent",
			oauthClientId: "parent-client-id",
			oauthClientSecret: "parent-client-secret",
			oauthRefreshToken: "parent-refresh-token",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns parent env credentials when the email is blank", async () => {
		await expect(resolveAdobeSignCredentialsForEmail("  ")).resolves.toEqual({
			source: "parent",
			oauthClientId: "parent-client-id",
			oauthClientSecret: "parent-client-secret",
			oauthRefreshToken: "parent-refresh-token",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns parent env credentials when the ENP has no sub-org Adobe credentials", async () => {
		mockCredentialQuery([])
		await expect(resolveAdobeSignCredentialsForEmail("solo@notary.test")).resolves.toEqual({
			source: "parent",
			oauthClientId: "parent-client-id",
			oauthClientSecret: "parent-client-secret",
			oauthRefreshToken: "parent-refresh-token",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})
	})

	it("returns stored sub-org credentials for an ENP onboarded into a firm with Adobe configured", async () => {
		mockCredentialQuery([
			{
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-client-secret", DATA_KEY),
				oauthRefreshTokenEncrypted: encryptEnvelopeString("firm-refresh-token", DATA_KEY),
				apiBaseUrl: "https://api.na1.adobesign.com",
				subOrgId: "firm-org-1",
			},
		])

		await expect(resolveAdobeSignCredentialsForEmail("enp@firm.test")).resolves.toEqual({
			source: "sub-org",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-client-secret",
			oauthRefreshToken: "firm-refresh-token",
			apiBaseUrl: "https://api.na1.adobesign.com",
			subOrgId: "firm-org-1",
		})
	})

	it("returns null refresh token when the firm hasn't completed the consent flow yet", async () => {
		mockCredentialQuery([
			{
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-client-secret", DATA_KEY),
				oauthRefreshTokenEncrypted: null,
				apiBaseUrl: "https://api.na1.adobesign.com",
				subOrgId: "firm-org-1",
			},
		])

		await expect(resolveAdobeSignCredentialsForEmail("enp@firm.test")).resolves.toEqual({
			source: "sub-org",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-client-secret",
			oauthRefreshToken: null,
			apiBaseUrl: "https://api.na1.adobesign.com",
			subOrgId: "firm-org-1",
		})
	})

	it("falls back to parent credentials when the stored client secret cannot be decrypted", async () => {
		mockCredentialQuery([
			{
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: "qlegal:v1:aes-256-gcm:not-valid",
				oauthRefreshTokenEncrypted: null,
				apiBaseUrl: "https://api.na1.adobesign.com",
				subOrgId: "firm-org-1",
			},
		])

		await expect(resolveAdobeSignCredentialsForEmail("enp@firm.test")).resolves.toEqual({
			source: "parent",
			oauthClientId: "parent-client-id",
			oauthClientSecret: "parent-client-secret",
			oauthRefreshToken: "parent-refresh-token",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})
	})
})

describe("resolveAdobeSignCredentialsForSubOrg", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		env.DATA_ENCRYPTION_KEY = DATA_KEY
	})

	it("returns stored credentials for a target sub-org", async () => {
		mockCredentialQuery([
			{
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-client-secret", DATA_KEY),
				oauthRefreshTokenEncrypted: null,
				apiBaseUrl: "https://api.na1.adobesign.com",
				subOrgId: "firm-org-1",
			},
		])

		await expect(resolveAdobeSignCredentialsForSubOrg("firm-org-1")).resolves.toEqual({
			source: "sub-org",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-client-secret",
			oauthRefreshToken: null,
			apiBaseUrl: "https://api.na1.adobesign.com",
			subOrgId: "firm-org-1",
		})
	})

	it("returns null when no row exists for the sub-org", async () => {
		mockCredentialQuery([])
		await expect(resolveAdobeSignCredentialsForSubOrg("no-such-org")).resolves.toBeNull()
	})
})

describe("decryptStoredAdobeSignSecret", () => {
	it("returns plaintext values unchanged", () => {
		expect(decryptStoredAdobeSignSecret("  raw-secret  ", DATA_KEY)).toBe("raw-secret")
	})

	it("decrypts envelope-encrypted values", () => {
		const encrypted = encryptEnvelopeString("hidden-secret", DATA_KEY)
		expect(decryptStoredAdobeSignSecret(encrypted, DATA_KEY)).toBe("hidden-secret")
	})
})

describe("parentAdobeSignApiCredentialsFromEnv", () => {
	it("returns null when parent env credentials are incomplete", () => {
		env.ADOBE_SIGN_OAUTH_CLIENT_ID = ""
		expect(parentAdobeSignApiCredentialsFromEnv()).toBeNull()
	})
})

describe("persistAdobeSignSubOrgRefreshToken", () => {
	function mockUpdateReturning(rows: unknown[]) {
		const query = {
			set: jest.fn(),
			where: jest.fn(),
			returning: jest.fn().mockResolvedValue(rows),
		}
		query.set.mockReturnValue(query)
		query.where.mockReturnValue(query)
		;(db.update as jest.Mock).mockReturnValue(query)
		return query
	}

	function mockAuditInsert() {
		const values = jest.fn().mockResolvedValue(undefined)
		;(db.insert as jest.Mock).mockReturnValue({ values })
		return values
	}

	beforeEach(() => {
		jest.clearAllMocks()
		;(env as { DATA_ENCRYPTION_KEY?: string }).DATA_ENCRYPTION_KEY = DATA_KEY
	})

	it("throws when the update affects zero rows (credential row gone)", async () => {
		mockUpdateReturning([])
		const values = mockAuditInsert()
		await expect(
			persistAdobeSignSubOrgRefreshToken("firm-org-1", "refresh-token")
		).rejects.toThrow(/no longer exists/)
		expect(values).not.toHaveBeenCalled()
	})

	it("stores the refresh token encrypted and audits who connected the account", async () => {
		const query = mockUpdateReturning([{ subOrgId: "firm-org-1" }])
		const values = mockAuditInsert()

		await persistAdobeSignSubOrgRefreshToken("firm-org-1", "refresh-token", {
			actorUserId: "admin-user-1",
		})

		const persisted = query.set.mock.calls[0]?.[0] as { oauthRefreshTokenEncrypted: string }
		expect(persisted.oauthRefreshTokenEncrypted).not.toContain("refresh-token")
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				actorUserId: "admin-user-1",
				eventType: "admin_adobe_sign_sub_org_refresh_token_stored",
				targetTable: "adobe_sign_sub_org_credentials",
				targetId: "firm-org-1",
			})
		)
	})
})
