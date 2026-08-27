import {
	atomicCreditPlatformTokenWallet,
	atomicCreditWarehouseTokenWallet,
	atomicDebitPlatformTokenWallet,
	atomicDebitWarehouseTokenWallet,
} from "./token-supply-wallets"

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

describe("warehouse token inventory", () => {
	it("credits a positive token amount onto the warehouse pool", async () => {
		const tx = updateReturning([{ availableTokens: 150 }])
		await expect(atomicCreditWarehouseTokenWallet(tx, { tokens: 50 })).resolves.toEqual({
			availableTokens: 150,
		})
	})

	it("returns null when the warehouse pool cannot cover a debit", async () => {
		const tx = updateReturning([])
		await expect(atomicDebitWarehouseTokenWallet(tx, { tokens: 20 })).resolves.toBeNull()
	})
})

describe("NotarioPH platform token inventory", () => {
	it("credits a positive token amount onto the platform pool", async () => {
		const tx = updateReturning([{ availableTokens: 80 }])
		await expect(atomicCreditPlatformTokenWallet(tx, { tokens: 20 })).resolves.toEqual({
			availableTokens: 80,
		})
	})

	it("debits when the platform pool has enough tokens", async () => {
		const tx = updateReturning([{ availableTokens: 60 }])
		await expect(atomicDebitPlatformTokenWallet(tx, { tokens: 20 })).resolves.toEqual({
			availableTokens: 60,
		})
	})
})
