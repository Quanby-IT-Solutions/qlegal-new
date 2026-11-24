import { and, eq, sql } from "drizzle-orm"

import {
	PLATFORM_TOKEN_WALLET_ID,
	platformTokenWallets,
	WAREHOUSE_TOKEN_WALLET_ID,
	warehouseTokenWallets,
} from "@repo/db/schema"

type PoolState = { availableTokens: number }

export async function ensureWarehouseTokenWalletTx(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	now = new Date()
): Promise<void> {
	await tx
		.insert(warehouseTokenWallets)
		.values({
			id: WAREHOUSE_TOKEN_WALLET_ID,
			availableTokens: 0,
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing()
}

export async function atomicCreditWarehouseTokenWallet(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { tokens: number; now?: Date }
): Promise<PoolState> {
	const tokens = Math.floor(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicCreditWarehouseTokenWallet requires a positive credit")
	}
	const now = input.now ?? new Date()
	await ensureWarehouseTokenWalletTx(tx, now)
	const rows = await tx
		.update(warehouseTokenWallets)
		.set({
			availableTokens: sql`${warehouseTokenWallets.availableTokens} + ${tokens}`,
			updatedAt: now,
		})
		.where(eq(warehouseTokenWallets.id, WAREHOUSE_TOKEN_WALLET_ID))
		.returning({ availableTokens: warehouseTokenWallets.availableTokens })
	const row = rows[0] as PoolState | undefined
	if (!row) throw new Error("Failed to credit warehouse token inventory")
	return row
}

export async function atomicDebitWarehouseTokenWallet(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { tokens: number; now?: Date }
): Promise<PoolState | null> {
	const tokens = Math.floor(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicDebitWarehouseTokenWallet requires a positive debit")
	}
	const now = input.now ?? new Date()
	const rows = await tx
		.update(warehouseTokenWallets)
		.set({
			availableTokens: sql`${warehouseTokenWallets.availableTokens} - ${tokens}`,
			updatedAt: now,
		})
		.where(
			and(
				eq(warehouseTokenWallets.id, WAREHOUSE_TOKEN_WALLET_ID),
				sql`${warehouseTokenWallets.availableTokens} >= ${tokens}`
			)
		)
		.returning({ availableTokens: warehouseTokenWallets.availableTokens })
	return (rows[0] as PoolState | undefined) ?? null
}

export async function ensurePlatformTokenWalletTx(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	now = new Date()
): Promise<void> {
	await tx
		.insert(platformTokenWallets)
		.values({
			id: PLATFORM_TOKEN_WALLET_ID,
			availableTokens: 0,
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing()
}

export async function atomicCreditPlatformTokenWallet(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { tokens: number; now?: Date }
): Promise<PoolState> {
	const tokens = Math.floor(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicCreditPlatformTokenWallet requires a positive credit")
	}
	const now = input.now ?? new Date()
	await ensurePlatformTokenWalletTx(tx, now)
	const rows = await tx
		.update(platformTokenWallets)
		.set({
			availableTokens: sql`${platformTokenWallets.availableTokens} + ${tokens}`,
			updatedAt: now,
		})
		.where(eq(platformTokenWallets.id, PLATFORM_TOKEN_WALLET_ID))
		.returning({ availableTokens: platformTokenWallets.availableTokens })
	const row = rows[0] as PoolState | undefined
	if (!row) throw new Error("Failed to credit Notario.PH token inventory")
	return row
}

export async function atomicDebitPlatformTokenWallet(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { tokens: number; now?: Date }
): Promise<PoolState | null> {
	const tokens = Math.floor(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicDebitPlatformTokenWallet requires a positive debit")
	}
	const now = input.now ?? new Date()
	const rows = await tx
		.update(platformTokenWallets)
		.set({
			availableTokens: sql`${platformTokenWallets.availableTokens} - ${tokens}`,
			updatedAt: now,
		})
		.where(
			and(
				eq(platformTokenWallets.id, PLATFORM_TOKEN_WALLET_ID),
				sql`${platformTokenWallets.availableTokens} >= ${tokens}`
			)
		)
		.returning({ availableTokens: platformTokenWallets.availableTokens })
	return (rows[0] as PoolState | undefined) ?? null
}
