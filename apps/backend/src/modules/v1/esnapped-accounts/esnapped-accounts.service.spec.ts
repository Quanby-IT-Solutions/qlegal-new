import { ORPCError } from "@orpc/server"

import { EsnappedApiError } from "@/services/esnapped/esnapped-errors"
import { EsnappedCredentialsCheckError } from "@/services/esnapped/esnapped-invoices"

import { EsnappedAccountsService, maskEsnappedUsername } from "./esnapped-accounts.service"

jest.mock("@/config/env.config", () => ({ env: { DATA_ENCRYPTION_KEY: "a".repeat(64) } }))

/** In-memory stand-in for the two tables the service reads. */
const mockState: {
	isEnp: boolean
	account: Record<string, unknown> | null
} = { isEnp: true, account: null }

jest.mock("@/common/database/database.client", () => {
	const schema = jest.requireActual("@repo/db/schema")
	return {
		db: {
			select: () => ({
				from: (table: unknown) => ({
					where: () => ({
						limit: async () => {
							if (table === schema.enpProfiles) {
								return mockState.isEnp ? [{ userId: "enp-1" }] : []
							}
							return mockState.account && !mockState.account.deletedAt ? [mockState.account] : []
						},
					}),
				}),
			}),
			insert: () => ({
				values: async (values: Record<string, unknown>) => {
					mockState.account = { id: "acct-1", ...values }
				},
			}),
			update: () => ({
				set: (values: Record<string, unknown>) => ({
					where: async () => {
						if (mockState.account) mockState.account = { ...mockState.account, ...values }
					},
				}),
			}),
		},
	}
})

function makeService() {
	const esnapped = {
		isEnabled: jest.fn(() => true),
		isConfigured: jest.fn(() => true),
		verifyCredentials: jest.fn(async () => undefined),
		forgetToken: jest.fn(),
	}
	return { svc: new EsnappedAccountsService(esnapped as never), esnapped }
}

const INPUT = { username: "notary@example.com", password: "pw-123", hmacSecret: "hmac-xyz" }

beforeEach(() => {
	mockState.isEnp = true
	mockState.account = null
})

describe("maskEsnappedUsername", () => {
	it("keeps only the first two characters of the local part", () => {
		expect(maskEsnappedUsername("notary@example.com")).toBe("no***@example.com")
		expect(maskEsnappedUsername("merchant01")).toBe("me***")
	})
})

describe("EsnappedAccountsService.connect", () => {
	it("verifies, encrypts, and round-trips the credentials", async () => {
		const { svc, esnapped } = makeService()

		const status = await svc.connect("enp-1", INPUT)

		expect(esnapped.verifyCredentials).toHaveBeenCalledWith(
			expect.objectContaining({ username: "notary@example.com", password: "pw-123" })
		)
		expect(status).toMatchObject({ status: "connected", username: "no***@example.com" })
		expect(mockState.account!.passwordEncrypted).not.toContain("pw-123")
		expect(mockState.account!.hmacSecretEncrypted).not.toContain("hmac-xyz")

		await expect(svc.credentialsFor("acct-1")).resolves.toEqual({
			accountId: "acct-1",
			username: "notary@example.com",
			password: "pw-123",
			hmacSecret: "hmac-xyz",
		})
		await expect(svc.isReadyForQuote("enp-1")).resolves.toBe(true)
	})

	it("reports a rejected login and does not save anything", async () => {
		const { svc, esnapped } = makeService()
		esnapped.verifyCredentials.mockRejectedValueOnce(
			new EsnappedCredentialsCheckError("login", true, new Error("401"))
		)

		const err = await svc.connect("enp-1", INPUT).catch((e: unknown) => e)

		expect(err).toBeInstanceOf(ORPCError)
		expect((err as ORPCError<string, unknown>).code).toBe("BAD_REQUEST")
		expect((err as Error).message).toBe("e-Snapped rejected the username or password.")
		expect(mockState.account).toBeNull()
	})

	it("reports a rejected HMAC secret separately", async () => {
		const { svc, esnapped } = makeService()
		esnapped.verifyCredentials.mockRejectedValueOnce(
			new EsnappedCredentialsCheckError("signature", true, new Error("403"))
		)

		await expect(svc.connect("enp-1", INPUT)).rejects.toThrow("e-Snapped rejected the HMAC secret.")
	})

	it("maps transient failures to BAD_GATEWAY", async () => {
		const { svc, esnapped } = makeService()
		esnapped.verifyCredentials.mockRejectedValueOnce(
			new EsnappedCredentialsCheckError("login", false, new Error("timeout"))
		)

		const err = await svc.connect("enp-1", INPUT).catch((e: unknown) => e)
		expect((err as ORPCError<string, unknown>).code).toBe("BAD_GATEWAY")
	})

	it("only lets notaries connect", async () => {
		mockState.isEnp = false
		const { svc } = makeService()
		await expect(svc.connect("enp-1", INPUT)).rejects.toThrow(
			"Only notaries can connect an e-Snapped account."
		)
	})

	it("rate-limits repeated attempts", async () => {
		const { svc, esnapped } = makeService()
		esnapped.verifyCredentials.mockRejectedValue(
			new EsnappedCredentialsCheckError("login", true, new Error("401"))
		)
		for (let i = 0; i < 5; i++) {
			await svc.connect("enp-1", INPUT).catch(() => undefined)
		}
		const err = await svc.connect("enp-1", INPUT).catch((e: unknown) => e)
		expect((err as ORPCError<string, unknown>).code).toBe("TOO_MANY_REQUESTS")
	})
})

describe("EsnappedAccountsService account lifecycle", () => {
	it("marks the account invalid when e-Snapped rejects a live request", async () => {
		const { svc } = makeService()
		await svc.connect("enp-1", INPUT)

		await svc.noteRequestFailure(
			"acct-1",
			new EsnappedApiError("e-Snapped GET /api/v1/invoices failed (401)", 401, null, null)
		)

		await expect(svc.status("enp-1")).resolves.toMatchObject({ status: "invalid" })
		await expect(svc.isReadyForQuote("enp-1")).resolves.toBe(false)
		await expect(svc.connectedCredentialsFor("acct-1")).resolves.toBeNull()
		await expect(svc.credentialsFor("acct-1")).resolves.toEqual(
			expect.objectContaining({ username: "notary@example.com" })
		)
	})

	it("ignores non-credential request failures", async () => {
		const { svc } = makeService()
		await svc.connect("enp-1", INPUT)

		await svc.noteRequestFailure("acct-1", new EsnappedApiError("boom", 500, null, null))

		await expect(svc.status("enp-1")).resolves.toMatchObject({ status: "connected" })
	})

	it("disconnect soft-deletes and blocks quotes", async () => {
		const { svc } = makeService()
		await svc.connect("enp-1", INPUT)

		await expect(svc.disconnect("enp-1")).resolves.toMatchObject({ status: "none" })
		await expect(svc.isReadyForQuote("enp-1")).resolves.toBe(false)
	})
})
