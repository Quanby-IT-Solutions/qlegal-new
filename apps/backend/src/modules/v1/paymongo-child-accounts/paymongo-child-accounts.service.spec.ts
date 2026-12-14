import { ORPCError } from "@orpc/server"

import {
	createPaymongoWebhook,
	findPaymongoChildAccount,
	listPaymongoWebhooks,
	PaymongoApiError,
} from "@/services/paymongo/paymongo-accounts"
import { decryptEnvelopeString } from "@/common/security/envelope-encryption"

import {
	PaymongoChildAccountsService,
	describePaymongoChildListError,
	isMissingPaymongoChildTableError,
	redactPaymongoSecrets,
} from "./paymongo-child-accounts.service"

let mockKeyMode: "live" | "test" | "other" | "missing" = "live"

jest.mock("@/config/env.config", () => ({
	env: {
		DATA_ENCRYPTION_KEY: "a".repeat(64),
		PAYMONGO_SECRET_KEY: "sk_live_test",
		BACKEND_PUBLIC_URL: "https://api.notario.test",
	},
}))

jest.mock("@/services/paymongo/paymongo.client", () => ({
	paymongoConfigured: () => true,
	paymongoSecretKeyMode: () => mockKeyMode,
}))

jest.mock("@/services/paymongo/paymongo-accounts", () => ({
	...jest.requireActual("@/services/paymongo/paymongo-accounts"),
	findPaymongoChildAccount: jest.fn(),
	listPaymongoWebhooks: jest.fn(),
	createPaymongoWebhook: jest.fn(),
	listAllActivatedPaymongoChildAccounts: jest.fn(),
}))

type Row = Record<string, unknown>
const state: { links: Row[]; isEnp: boolean; nextId: number } = { links: [], isEnp: true, nextId: 1 }

jest.mock("@/common/database/database.client", () => {
	const schema = jest.requireActual("@repo/db/schema")
	const active = () => state.links.filter(r => !r.deletedAt)
	return {
		db: {
			select: (cols?: Record<string, unknown>) => ({
				from: (table: unknown) => {
					const rowsFor = () => {
						if (table === schema.enpProfiles) return state.isEnp ? [{ userId: "enp-1" }] : []
						if (cols && "secret" in cols) return active().map(r => ({ secret: r.webhookSecretEncrypted }))
						return active()
					}
					const chain = {
						where: () => ({
							limit: async () => rowsFor(),
							then: (res: (v: unknown) => unknown) => Promise.resolve(rowsFor()).then(res),
						}),
						innerJoin: () => Promise.resolve([]),
						leftJoin: () => ({ where: async () => [] }),
					}
					return chain
				},
			}),
			insert: () => ({
				values: (values: Row) => ({
					returning: async () => {
						const row = { id: `link-${state.nextId++}`, deletedAt: null, ...values }
						state.links.push(row)
						return [{ id: row.id }]
					},
				}),
			}),
			update: () => ({
				set: (values: Row) => ({
					where: async () => {
						for (const r of active()) Object.assign(r, values)
					},
				}),
			}),
		},
	}
})

const findMock = findPaymongoChildAccount as jest.Mock
const listHooksMock = listPaymongoWebhooks as jest.Mock
const createHookMock = createPaymongoWebhook as jest.Mock

const CHILD = "org_3607a3a03e185740e4c706cc"

beforeEach(() => {
	mockKeyMode = "live"
	state.links = []
	state.isEnp = true
	state.nextId = 1
	findMock.mockReset()
	listHooksMock.mockReset().mockResolvedValue([])
	createHookMock.mockReset().mockResolvedValue({
		id: "hook_1",
		url: "https://api.notario.test/api/v1/payments/paymongo/webhook",
		status: "enabled",
		events: [],
		secretKey: "whsk_child_secret",
	})
})

function activated(id = CHILD) {
	return {
		ok: true,
		account: { id, tradeName: "RECOSOSA LAW FIRM", activationStatus: "activated", type: "merchant" },
	}
}

describe("PaymongoChildAccountsService.link", () => {
	it("stores an activated child and registers its webhook with the secret encrypted", async () => {
		findMock.mockResolvedValue(activated())
		const svc = new PaymongoChildAccountsService()
		const status = await svc.link("enp-1", ` ${CHILD} `)
		expect(status).toMatchObject({
			status: "linked",
			childAccountId: CHILD,
			tradeName: "RECOSOSA LAW FIRM",
			linkSource: "enp",
			webhookRegistered: true,
		})
		expect(createHookMock).toHaveBeenCalledWith(CHILD, {
			url: "https://api.notario.test/api/v1/payments/paymongo/webhook",
			events: ["checkout_session.payment.paid", "payment.paid"],
		})
		const stored = state.links[0]!.webhookSecretEncrypted as string
		expect(stored).not.toContain("whsk_child_secret")
		expect(decryptEnvelopeString(stored, "a".repeat(64))).toBe("whsk_child_secret")
		await expect(svc.childWebhookSecrets()).resolves.toEqual(["whsk_child_secret"])
	})

	it("reuses an existing webhook on the child instead of creating another", async () => {
		findMock.mockResolvedValue(activated())
		listHooksMock.mockResolvedValue([
			{
				id: "hook_existing",
				url: "https://api.notario.test/api/v1/payments/paymongo/webhook",
				status: "enabled",
				events: [],
				secretKey: "whsk_existing",
			},
		])
		const svc = new PaymongoChildAccountsService()
		await svc.link("enp-1", CHILD)
		expect(createHookMock).not.toHaveBeenCalled()
		expect(state.links[0]!.webhookId).toBe("hook_existing")
	})

	it("keeps the link when webhook registration fails and records the error", async () => {
		findMock.mockResolvedValue(activated())
		createHookMock.mockRejectedValue(new Error("boom"))
		const svc = new PaymongoChildAccountsService()
		const status = await svc.link("enp-1", CHILD)
		expect(status.status).toBe("linked")
		expect(status.webhookRegistered).toBe(false)
		expect(status.webhookError).toContain("boom")
	})

	it("rejects ids that are not org_ ids without calling PayMongo", async () => {
		const svc = new PaymongoChildAccountsService()
		await expect(svc.link("enp-1", "acct_123")).rejects.toBeInstanceOf(ORPCError)
		expect(findMock).not.toHaveBeenCalled()
	})

	it("rejects an id that is not a child of Quanby", async () => {
		findMock.mockResolvedValue({ ok: false, reason: "not_found", account: null })
		const svc = new PaymongoChildAccountsService()
		await expect(svc.link("enp-1", CHILD)).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(state.links).toHaveLength(0)
	})

	it("rejects a child that is not activated", async () => {
		findMock.mockResolvedValue({
			ok: false,
			reason: "not_activated",
			account: { id: CHILD, tradeName: null, activationStatus: "under_review", type: "merchant" },
		})
		const svc = new PaymongoChildAccountsService()
		await expect(svc.link("enp-1", CHILD)).rejects.toMatchObject({ code: "BAD_REQUEST" })
	})

	it("rejects a child already linked to another ENP", async () => {
		state.links = [{ id: "link-x", enpUserId: "enp-2", childAccountId: CHILD, status: "linked", deletedAt: null }]
		const svc = new PaymongoChildAccountsService()
		await expect(svc.link("enp-1", CHILD)).rejects.toMatchObject({ code: "CONFLICT" })
		expect(findMock).not.toHaveBeenCalled()
	})
})

describe("routing", () => {
	it("falls back to the Quanby account for unlinked ENPs", async () => {
		const svc = new PaymongoChildAccountsService()
		await expect(svc.routingForEnp("enp-1")).resolves.toEqual({ kind: "platform" })
	})

	it("routes linked ENPs to their child account", async () => {
		state.links = [
			{ id: "l1", enpUserId: "enp-1", childAccountId: CHILD, tradeName: "Firm", status: "linked", deletedAt: null },
		]
		const svc = new PaymongoChildAccountsService()
		await expect(svc.routingForEnp("enp-1")).resolves.toEqual({
			kind: "child",
			childAccountId: CHILD,
			tradeName: "Firm",
		})
	})

	it("does not silently fall back when a linked child was rejected", async () => {
		state.links = [
			{ id: "l1", enpUserId: "enp-1", childAccountId: CHILD, status: "linked", deletedAt: null },
		]
		const svc = new PaymongoChildAccountsService()
		await svc.noteChildRejected(CHILD, "403 not authorized")
		expect(state.links[0]!.status).toBe("invalid")
		await expect(svc.routingForEnp("enp-1")).rejects.toThrow(/rejected this notary's linked PayMongo account/)
	})

	it("unlink soft-deletes so the ENP falls back to Quanby", async () => {
		state.links = [
			{ id: "l1", enpUserId: "enp-1", childAccountId: CHILD, status: "linked", deletedAt: null },
		]
		const svc = new PaymongoChildAccountsService()
		const status = await svc.unlink("enp-1")
		expect(status.status).toBe("none")
		expect(state.links[0]!.deletedAt).toBeInstanceOf(Date)
	})
})

describe("admin list error reasons", () => {
	it("detects a missing paymongo_child_accounts table, including wrapped causes", () => {
		const pg = Object.assign(new Error('relation "paymongo_child_accounts" does not exist'), { code: "42P01" })
		const wrapped = new Error("Failed query: select ...", { cause: pg })
		expect(isMissingPaymongoChildTableError(wrapped)).toBe(true)
		expect(describePaymongoChildListError(wrapped)).toMatch(/migration has not been applied/)
		expect(isMissingPaymongoChildTableError(new Error("boom"))).toBe(false)
	})

	it("reports the PayMongo status and detail", () => {
		const e = new PaymongoApiError("x", 403, "Test mode is not supported", false)
		expect(describePaymongoChildListError(e)).toBe("PayMongo returned HTTP 403: Test mode is not supported.")
	})

	it("says when the server key is a test key after a 401/403", () => {
		mockKeyMode = "test"
		const e = new PaymongoApiError("x", 401, "Invalid API key", false)
		expect(describePaymongoChildListError(e)).toContain("test key (sk_test)")
	})

	it("redacts keys and auth headers", () => {
		const out = redactPaymongoSecrets("bad sk_live_abc123 and Basic c2tfbGl2ZV8= ")
		expect(out).not.toContain("abc123")
		expect(out).not.toContain("c2tfbGl2ZV8")
	})
})
