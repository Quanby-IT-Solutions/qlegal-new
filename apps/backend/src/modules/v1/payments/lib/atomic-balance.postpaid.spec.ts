import {
	atomicApplyPostpaidDebit,
	atomicMoveUnbilledToStatement,
	splitPostpaidDebit,
} from "./atomic-balance"

const mockDefaultLimit = jest.fn(async () => 1000)
const mockUnpaidStatementTokens = jest.fn(async () => 0)

jest.mock("@/common/database/database.client", () => ({ db: {} }))
jest.mock("@/modules/v1/platform-modules/lib/postpaid-billing-module", () => ({
	loadPostpaidDefaultCreditLimitTokens: () => mockDefaultLimit(),
}))
jest.mock("@/modules/v1/postpaid/lib/postpaid-status", () => ({
	...jest.requireActual("@/modules/v1/postpaid/lib/postpaid-status"),
	loadUnpaidStatementTokens: () => mockUnpaidStatementTokens(),
}))

function walletTx(row: Record<string, number> | undefined) {
	const updates: Record<string, unknown>[] = []
	const tx = {
		select: () => ({
			from: () => ({
				where: () => ({
					for: () => ({ limit: async () => (row ? [row] : []) }),
				}),
			}),
		}),
		update: () => ({
			set: (values: Record<string, unknown>) => {
				updates.push(values)
				return { where: async () => undefined }
			},
		}),
	}
	return { tx, updates }
}

describe("splitPostpaidDebit", () => {
	it("spends the balance first and bills the rest", () => {
		expect(splitPostpaidDebit({ availableTokens: 3, tokens: 5 })).toEqual({
			debitedFromBalance: 3,
			postpaidTokens: 2,
		})
		expect(splitPostpaidDebit({ availableTokens: 10, tokens: 4 })).toEqual({
			debitedFromBalance: 4,
			postpaidTokens: 0,
		})
	})

	it("respects the cap when Billeroo couldn't redeem purchased Qredits", () => {
		expect(splitPostpaidDebit({ availableTokens: 10, tokens: 6, maxFromBalance: 2 })).toEqual({
			debitedFromBalance: 2,
			postpaidTokens: 4,
		})
		expect(splitPostpaidDebit({ availableTokens: 10, tokens: 6, maxFromBalance: 0 })).toEqual({
			debitedFromBalance: 0,
			postpaidTokens: 6,
		})
	})

	it("treats a negative balance as empty", () => {
		expect(splitPostpaidDebit({ availableTokens: -4, tokens: 2 })).toEqual({
			debitedFromBalance: 0,
			postpaidTokens: 2,
		})
	})
})

describe("atomicApplyPostpaidDebit", () => {
	it("debits the balance bonus-first and adds the remainder to unbilled usage", async () => {
		const { tx, updates } = walletTx({
			availableTokens: 2,
			tokenDebt: 0,
			postpaidUnbilledTokens: 5,
		})
		const result = await atomicApplyPostpaidDebit(tx, {
			userId: "enp-1",
			workspaceSubOrgId: "ws-1",
			tokens: 6,
		})
		expect(result).toMatchObject({ availableTokens: 0, debitedFromBalance: 2, postpaidTokens: 4 })
		expect(updates[0]).toMatchObject({ availableTokens: 0, postpaidUnbilledTokens: 9 })
		expect(updates[0]).toHaveProperty("bonusTokens")
		expect(updates[0]).toHaveProperty("purchasedTokens")
	})

	it("leaves bonus/purchased buckets alone when nothing comes from the balance", async () => {
		const { tx, updates } = walletTx({
			availableTokens: 0,
			tokenDebt: 0,
			postpaidUnbilledTokens: 0,
		})
		await atomicApplyPostpaidDebit(tx, { userId: "enp-1", workspaceSubOrgId: "ws-1", tokens: 3 })
		expect(updates[0]).toMatchObject({ availableTokens: 0, postpaidUnbilledTokens: 3 })
		expect(updates[0]).not.toHaveProperty("bonusTokens")
	})

	it("rejects non-positive debits and missing wallets", async () => {
		await expect(
			atomicApplyPostpaidDebit(walletTx(undefined).tx, {
				userId: "enp-1",
				workspaceSubOrgId: "ws-1",
				tokens: 0,
			})
		).rejects.toThrow("positive")
		await expect(
			atomicApplyPostpaidDebit(walletTx(undefined).tx, {
				userId: "enp-1",
				workspaceSubOrgId: "ws-1",
				tokens: 1,
			})
		).rejects.toThrow("existing wallet")
	})
})

describe("atomicApplyPostpaidDebit with enforceLimit", () => {
	beforeEach(() => {
		mockDefaultLimit.mockClear()
		mockDefaultLimit.mockResolvedValue(1000)
		mockUnpaidStatementTokens.mockResolvedValue(0)
	})

	it("posts a spend that fits inside the remaining headroom", async () => {
		mockDefaultLimit.mockResolvedValue(10)
		mockUnpaidStatementTokens.mockResolvedValue(4)
		const { tx, updates } = walletTx({
			availableTokens: 1,
			tokenDebt: 0,
			postpaidUnbilledTokens: 2,
		})
		const result = await atomicApplyPostpaidDebit(tx, {
			userId: "enp-1",
			workspaceSubOrgId: "ws-1",
			tokens: 5,
			enforceLimit: true,
		})
		expect(result).toMatchObject({ debitedFromBalance: 1, postpaidTokens: 4 })
		expect(updates[0]).toMatchObject({ postpaidUnbilledTokens: 6 })
	})

	it("returns null without writing when the unbilled part passes the limit", async () => {
		mockDefaultLimit.mockResolvedValue(10)
		mockUnpaidStatementTokens.mockResolvedValue(4)
		const { tx, updates } = walletTx({
			availableTokens: 0,
			tokenDebt: 0,
			postpaidUnbilledTokens: 2,
		})
		await expect(
			atomicApplyPostpaidDebit(tx, {
				userId: "enp-1",
				workspaceSubOrgId: "ws-1",
				tokens: 5,
				enforceLimit: true,
			})
		).resolves.toBeNull()
		expect(updates).toHaveLength(0)
	})

	it("uses the wallet's own limit instead of the platform default", async () => {
		const { tx } = walletTx({
			availableTokens: 0,
			tokenDebt: 0,
			postpaidUnbilledTokens: 0,
			postpaidCreditLimitTokens: 2,
		})
		await expect(
			atomicApplyPostpaidDebit(tx, {
				userId: "enp-1",
				workspaceSubOrgId: "ws-1",
				tokens: 3,
				enforceLimit: true,
			})
		).resolves.toBeNull()
		expect(mockDefaultLimit).not.toHaveBeenCalled()
	})

	it("still posts past the limit without enforceLimit (end-of-session charges)", async () => {
		mockDefaultLimit.mockResolvedValue(1)
		const { tx, updates } = walletTx({
			availableTokens: 0,
			tokenDebt: 0,
			postpaidUnbilledTokens: 5,
		})
		const result = await atomicApplyPostpaidDebit(tx, {
			userId: "enp-1",
			workspaceSubOrgId: "ws-1",
			tokens: 3,
		})
		expect(result.postpaidTokens).toBe(3)
		expect(updates[0]).toMatchObject({ postpaidUnbilledTokens: 8 })
	})
})

describe("atomicMoveUnbilledToStatement", () => {
	it("moves only what is unbilled so later usage stays on the counter", async () => {
		const { tx, updates } = walletTx({ postpaidUnbilledTokens: 7 })
		await expect(
			atomicMoveUnbilledToStatement(tx, { userId: "enp-1", workspaceSubOrgId: "ws-1", tokens: 5 })
		).resolves.toBe(5)
		expect(updates[0]).toMatchObject({ postpaidUnbilledTokens: 2 })
	})

	it("never goes below zero", async () => {
		const { tx, updates } = walletTx({ postpaidUnbilledTokens: 3 })
		await expect(
			atomicMoveUnbilledToStatement(tx, { userId: "enp-1", workspaceSubOrgId: "ws-1", tokens: 9 })
		).resolves.toBe(3)
		expect(updates[0]).toMatchObject({ postpaidUnbilledTokens: 0 })
	})
})
