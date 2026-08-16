import {
	atomicCreditSubOrgTokenWallet,
	atomicDebitSubOrgTokenWallet,
} from "./sub-org-token-wallet"

function updateReturning(rows: unknown[]) {
	return {
		update: jest.fn().mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					returning: jest.fn().mockResolvedValue(rows),
				}),
			}),
		}),
		insert: jest.fn().mockReturnValue({
			values: jest.fn().mockReturnValue({
				onConflictDoNothing: jest.fn().mockResolvedValue(undefined),
			}),
		}),
	}
}

describe("sub-org token inventory", () => {
	it("credits a positive token amount onto the pool", async () => {
		const tx = updateReturning([{ availableTokens: 150 }])
		await expect(
			atomicCreditSubOrgTokenWallet(tx, { subOrgId: "org-a", tokens: 50 })
		).resolves.toEqual({ availableTokens: 150 })
	})

	it("returns null when the pool cannot cover a debit", async () => {
		const tx = updateReturning([])
		await expect(
			atomicDebitSubOrgTokenWallet(tx, { subOrgId: "org-a", tokens: 20 })
		).resolves.toBeNull()
	})

	it("debits when the pool has enough tokens", async () => {
		const tx = updateReturning([{ availableTokens: 80 }])
		await expect(
			atomicDebitSubOrgTokenWallet(tx, { subOrgId: "org-a", tokens: 20 })
		).resolves.toEqual({ availableTokens: 80 })
	})
})
