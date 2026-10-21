import { createHash } from "node:crypto"

import { db } from "@/common/database/database.client"
import { encryptEnvelopeString } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

import {
	doconchainApiTokenCacheKey,
	doconchainApiTokenClientKeyFingerprint,
	invalidatePersistedDoconchainApiTokensForEmail,
	loadPersistedDoconchainApiToken,
	persistDoconchainApiToken,
} from "./doconchain-api-token-store"

const DATA_KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="

jest.mock("@/config/env.config", () => ({
	env: {
		DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
	},
}))

jest.mock("@repo/db/schema", () => ({
	doconchainApiTokens: {
		email: "doconchain_api_tokens.email",
		clientKeyFingerprint: "doconchain_api_tokens.client_key_fingerprint",
		tokenEncrypted: "doconchain_api_tokens.token_encrypted",
		expiresAt: "doconchain_api_tokens.expires_at",
		createdAt: "doconchain_api_tokens.created_at",
		updatedAt: "doconchain_api_tokens.updated_at",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		delete: jest.fn(),
	},
}))

describe("doconchain-api-token-store", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		Object.assign(env, { DATA_ENCRYPTION_KEY: DATA_KEY })
	})

	it("builds a stable email::fingerprint cache key", () => {
		const fp = createHash("sha256").update("client-key").digest("hex").slice(0, 16)
		expect(doconchainApiTokenClientKeyFingerprint("client-key")).toBe(fp)
		expect(doconchainApiTokenCacheKey("ENP@Example.COM", "client-key")).toBe(
			`enp@example.com::${fp}`
		)
	})

	it("loads a still-valid encrypted token from the DB", async () => {
		const token = "dc.jwt.token"
		const encrypted = encryptEnvelopeString(token, DATA_KEY)
		const expiresAt = new Date(Date.now() + 60 * 60 * 1000)
		const query = {
			from: jest.fn(),
			where: jest.fn(),
			limit: jest.fn().mockResolvedValue([{ tokenEncrypted: encrypted, expiresAt }]),
		}
		query.from.mockReturnValue(query)
		query.where.mockReturnValue(query)
		;(db.select as jest.Mock).mockReturnValue(query)

		await expect(
			loadPersistedDoconchainApiToken({ email: "enp@example.com", clientKey: "client-key" })
		).resolves.toEqual({ token, expiresAtMs: expiresAt.getTime() })
	})

	it("returns null when the persisted token is near expiry", async () => {
		const query = {
			from: jest.fn(),
			where: jest.fn(),
			limit: jest.fn().mockResolvedValue([
				{
					tokenEncrypted: "plain-token",
					expiresAt: new Date(Date.now() + 5_000),
				},
			]),
		}
		query.from.mockReturnValue(query)
		query.where.mockReturnValue(query)
		;(db.select as jest.Mock).mockReturnValue(query)

		await expect(
			loadPersistedDoconchainApiToken({ email: "enp@example.com", clientKey: "client-key" })
		).resolves.toBeNull()
	})

	it("upserts an encrypted token on persist", async () => {
		const onConflictDoUpdate = jest.fn().mockResolvedValue(undefined)
		const values = jest.fn().mockReturnValue({ onConflictDoUpdate })
		;(db.insert as jest.Mock).mockReturnValue({ values })

		await persistDoconchainApiToken({
			email: "ENP@Example.COM",
			clientKey: "client-key",
			token: "fresh-token",
			expiresAtMs: Date.now() + 86_400_000,
		})

		expect(db.insert).toHaveBeenCalled()
		expect(values).toHaveBeenCalled()
		const inserted = values.mock.calls[0][0] as {
			email: string
			clientKeyFingerprint: string
			tokenEncrypted: string
		}
		expect(inserted.email).toBe("enp@example.com")
		expect(inserted.clientKeyFingerprint).toBe(doconchainApiTokenClientKeyFingerprint("client-key"))
		expect(inserted.tokenEncrypted.startsWith("qlegal:v1:aes-256-gcm:")).toBe(true)
		expect(onConflictDoUpdate).toHaveBeenCalled()
	})

	it("deletes all rows for an email on invalidate", async () => {
		const where = jest.fn().mockResolvedValue(undefined)
		;(db.delete as jest.Mock).mockReturnValue({ where })

		await invalidatePersistedDoconchainApiTokensForEmail("ENP@Example.COM")

		expect(db.delete).toHaveBeenCalled()
		expect(where).toHaveBeenCalled()
	})
})
