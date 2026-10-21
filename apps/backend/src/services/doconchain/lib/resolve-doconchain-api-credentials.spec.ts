import { db } from "@/common/database/database.client"
import { encryptEnvelopeString } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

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
		Object.assign(env, {
			DOCONCHAIN_CLIENT_KEY: "parent-key",
			DOCONCHAIN_CLIENT_SECRET: "parent-secret",
			DATA_ENCRYPTION_KEY: DATA_KEY,
		})
		firmScopeMock.mockResolvedValue(null)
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
		Object.assign(env, { DATA_ENCRYPTION_KEY: DATA_KEY })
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
		Object.assign(env, {
			DOCONCHAIN_CLIENT_KEY: "",
			DOCONCHAIN_CLIENT_SECRET: "parent-secret",
		})
		expect(parentDoconchainApiCredentialsFromEnv()).toBeNull()
	})
})
