import { db } from "@/common/database/database.client"
import { encryptEnvelopeString } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

import { loadEnpDoconchainOrgScopeByEmail } from "./doconchain-org-scope"
import {
	decryptStoredDoconchainClientSecret,
	parentDoconchainApiCredentialsFromEnv,
	resolveDoconchainApiCredentialsForEmail,
	resolveDoconchainApiCredentialsForSubOrganization,
} from "./resolve-doconchain-api-credentials"
import { resolveDoconchainFirmQlegalSubOrgIdForEmail } from "./resolve-doconchain-workspace-scope"

const DATA_KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_CLIENT_KEY: "parent-key",
		DOCONCHAIN_CLIENT_SECRET: "parent-secret",
		DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
	},
}))

jest.mock("./resolve-doconchain-workspace-scope", () => ({
	resolveDoconchainFirmQlegalSubOrgIdForEmail: jest.fn(),
}))

jest.mock("./doconchain-org-scope", () => ({
	loadEnpDoconchainOrgScopeByEmail: jest.fn().mockResolvedValue(null),
}))

jest.mock("@repo/db/schema", () => ({
	doconchainSubOrgInvites: {
		qlegalSubOrgId: "doconchain_sub_org_invites.qlegal_sub_org_id",
		subOrganizationUuid: "doconchain_sub_org_invites.sub_organization_uuid",
		doconchainOrganizationId: "doconchain_sub_org_invites.doconchain_organization_id",
		updatedAt: "doconchain_sub_org_invites.updated_at",
	},
	doconchainSubOrgCredentials: {
		clientKey: "doconchain_sub_org_credentials.client_key",
		clientSecretEncrypted: "doconchain_sub_org_credentials.client_secret_encrypted",
		subOrganizationUuid: "doconchain_sub_org_credentials.sub_organization_uuid",
		doconchainOrganizationId: "doconchain_sub_org_credentials.doconchain_organization_id",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

const firmScopeMock = resolveDoconchainFirmQlegalSubOrgIdForEmail as jest.Mock
const orgScopeMock = loadEnpDoconchainOrgScopeByEmail as jest.Mock

const STORED_SUB_ORG_ROW = {
	clientKey: "sub-org-key",
	clientSecretEncrypted: encryptEnvelopeString("sub-org-secret", DATA_KEY),
	subOrganizationUuid: "dc-sub-uuid",
}
const SUB_ORG_CREDENTIALS = {
	source: "sub-org",
	clientKey: "sub-org-key",
	clientSecret: "sub-org-secret",
	subOrganizationUuid: "dc-sub-uuid",
}
const PARENT_CREDENTIALS = {
	source: "parent",
	clientKey: "parent-key",
	clientSecret: "parent-secret",
}

function mockCredentialQuery(rows: unknown[]) {
	const query = {
		from: jest.fn(),
		innerJoin: jest.fn(),
		where: jest.fn(),
		orderBy: jest.fn(),
		limit: jest.fn().mockResolvedValue(rows),
	}
	query.from.mockReturnValue(query)
	query.innerJoin.mockReturnValue(query)
	query.where.mockReturnValue(query)
	query.orderBy.mockReturnValue(query)
	;(db.select as jest.Mock).mockReturnValue(query)
	return query
}

describe("resolveDoconchainApiCredentialsForEmail", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		env.DOCONCHAIN_CLIENT_KEY = "parent-key"
		env.DOCONCHAIN_CLIENT_SECRET = "parent-secret"
		env.DATA_ENCRYPTION_KEY = DATA_KEY
		firmScopeMock.mockResolvedValue(null)
		orgScopeMock.mockResolvedValue(null)
	})

	describe("stored DocOnChain org scope", () => {
		it("uses the parent key when the account is in the parent org, even in the firm workspace", async () => {
			orgScopeMock.mockResolvedValue("parent")
			firmScopeMock.mockResolvedValue("firm-1")
			mockCredentialQuery([STORED_SUB_ORG_ROW])

			await expect(
				resolveDoconchainApiCredentialsForEmail("enp@firm.test", { activeContext: "firm" })
			).resolves.toEqual(PARENT_CREDENTIALS)
			expect(firmScopeMock).not.toHaveBeenCalled()
			expect(db.select).not.toHaveBeenCalled()
		})

		it("uses the firm key when the account is in the sub-org, even in the personal workspace", async () => {
			orgScopeMock.mockResolvedValue("firm")
			firmScopeMock.mockResolvedValue("firm-1")
			mockCredentialQuery([STORED_SUB_ORG_ROW])

			await expect(
				resolveDoconchainApiCredentialsForEmail("enp@firm.test", { activeContext: "personal" })
			).resolves.toEqual(SUB_ORG_CREDENTIALS)
			expect(firmScopeMock).toHaveBeenCalledWith("enp@firm.test", "firm")
		})

		it("falls back to the parent key when scope says firm but no firm credentials are stored", async () => {
			orgScopeMock.mockResolvedValue("firm")
			firmScopeMock.mockResolvedValue(null)

			await expect(resolveDoconchainApiCredentialsForEmail("left@firm.test")).resolves.toEqual(
				PARENT_CREDENTIALS
			)
		})

		it("ignores the stored scope when asked to follow the workspace", async () => {
			orgScopeMock.mockResolvedValue("firm")
			firmScopeMock.mockResolvedValue(null)

			await expect(
				resolveDoconchainApiCredentialsForEmail("enp@firm.test", {
					activeContext: "personal",
					ignoreOrgScope: true,
				})
			).resolves.toEqual(PARENT_CREDENTIALS)
			expect(orgScopeMock).not.toHaveBeenCalled()
			expect(firmScopeMock).toHaveBeenCalledWith("enp@firm.test", "personal")
		})
	})

	describe("forceSubOrg", () => {
		it("returns the firm key regardless of scope and workspace", async () => {
			orgScopeMock.mockResolvedValue("parent")
			firmScopeMock.mockResolvedValue("firm-1")
			mockCredentialQuery([STORED_SUB_ORG_ROW])

			await expect(
				resolveDoconchainApiCredentialsForEmail("enp@firm.test", { forceSubOrg: true })
			).resolves.toEqual(SUB_ORG_CREDENTIALS)
			expect(orgScopeMock).not.toHaveBeenCalled()
			expect(firmScopeMock).toHaveBeenCalledWith("enp@firm.test", "firm")
		})

		it("returns null for a personal-only ENP instead of the parent key", async () => {
			firmScopeMock.mockResolvedValue(null)

			await expect(
				resolveDoconchainApiCredentialsForEmail("solo@notary.test", { forceSubOrg: true })
			).resolves.toBeNull()
			expect(db.select).not.toHaveBeenCalled()
		})
	})

	it("returns parent env credentials when forced", async () => {
		await expect(
			resolveDoconchainApiCredentialsForEmail("enp@firm.test", { forceParent: true })
		).resolves.toEqual({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
		expect(db.select).not.toHaveBeenCalled()
		expect(firmScopeMock).not.toHaveBeenCalled()
	})

	it("returns parent env credentials when the email is blank", async () => {
		await expect(resolveDoconchainApiCredentialsForEmail("  ")).resolves.toEqual({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns parent credentials in personal workspace even when the ENP has a firm invite", async () => {
		firmScopeMock.mockResolvedValue(null)
		await expect(
			resolveDoconchainApiCredentialsForEmail("enp@firm.test", { activeContext: "personal" })
		).resolves.toEqual({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
		expect(firmScopeMock).toHaveBeenCalledWith("enp@firm.test", "personal")
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns parent env credentials when the ENP is not in a DocOnChain sub-org", async () => {
		firmScopeMock.mockResolvedValue("firm-1")
		mockCredentialQuery([])
		await expect(resolveDoconchainApiCredentialsForEmail("solo@notary.test")).resolves.toEqual({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
	})

	it("returns stored sub-org credentials for an ENP in an active firm workspace", async () => {
		firmScopeMock.mockResolvedValue("firm-1")
		mockCredentialQuery([
			{
				clientKey: "sub-org-key",
				clientSecretEncrypted: encryptEnvelopeString("sub-org-secret", DATA_KEY),
				subOrganizationUuid: "dc-sub-uuid",
			},
		])

		await expect(
			resolveDoconchainApiCredentialsForEmail("enp@firm.test", { activeContext: "firm" })
		).resolves.toEqual({
			source: "sub-org",
			clientKey: "sub-org-key",
			clientSecret: "sub-org-secret",
			subOrganizationUuid: "dc-sub-uuid",
		})
	})

	it("accepts legacy plaintext sub-org secrets", async () => {
		firmScopeMock.mockResolvedValue("firm-1")
		mockCredentialQuery([
			{
				clientKey: "sub-org-key",
				clientSecretEncrypted: "legacy-secret",
				subOrganizationUuid: "dc-sub-uuid",
			},
		])

		await expect(resolveDoconchainApiCredentialsForEmail("enp@firm.test")).resolves.toEqual({
			source: "sub-org",
			clientKey: "sub-org-key",
			clientSecret: "legacy-secret",
			subOrganizationUuid: "dc-sub-uuid",
		})
	})

	it("falls back to parent credentials when the stored secret cannot be decrypted", async () => {
		firmScopeMock.mockResolvedValue("firm-1")
		mockCredentialQuery([
			{
				clientKey: "sub-org-key",
				clientSecretEncrypted: "qlegal:v1:aes-256-gcm:not-valid",
				subOrganizationUuid: "dc-sub-uuid",
			},
		])

		await expect(resolveDoconchainApiCredentialsForEmail("enp@firm.test")).resolves.toEqual({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
	})
})

describe("resolveDoconchainApiCredentialsForSubOrganization", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		env.DATA_ENCRYPTION_KEY = DATA_KEY
	})

	it("returns stored credentials for a target sub-organization", async () => {
		mockCredentialQuery([
			{
				clientKey: "target-sub-org-key",
				clientSecretEncrypted: encryptEnvelopeString("target-sub-org-secret", DATA_KEY),
				subOrganizationUuid: "dc-sub-uuid",
			},
		])

		await expect(
			resolveDoconchainApiCredentialsForSubOrganization("dc-sub-uuid", "173")
		).resolves.toEqual({
			source: "sub-org",
			clientKey: "target-sub-org-key",
			clientSecret: "target-sub-org-secret",
			subOrganizationUuid: "dc-sub-uuid",
		})
	})
})

describe("decryptStoredDoconchainClientSecret", () => {
	it("returns plaintext values unchanged", () => {
		expect(decryptStoredDoconchainClientSecret("  raw-secret  ", DATA_KEY)).toBe("raw-secret")
	})

	it("decrypts envelope-encrypted values", () => {
		const encrypted = encryptEnvelopeString("hidden-secret", DATA_KEY)
		expect(decryptStoredDoconchainClientSecret(encrypted, DATA_KEY)).toBe("hidden-secret")
	})
})

describe("parentDoconchainApiCredentialsFromEnv", () => {
	it("returns null when parent env credentials are missing", () => {
		env.DOCONCHAIN_CLIENT_KEY = ""
		env.DOCONCHAIN_CLIENT_SECRET = "parent-secret"
		expect(parentDoconchainApiCredentialsFromEnv()).toBeNull()
	})
})
