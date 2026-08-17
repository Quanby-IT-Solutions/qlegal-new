import { and, eq, sql } from "drizzle-orm"

import { subOrgTokenWallets } from "@repo/db/schema"

type PoolState = { availableTokens: number }

export async function ensureSubOrgTokenWalletTx(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	subOrgId: string,
	now = new Date()
): Promise<void> {
	await tx
		.insert(subOrgTokenWallets)
		.values({
			subOrgId,
			availableTokens: 0,
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing()
}

export async function atomicCreditSubOrgTokenWallet(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { subOrgId: string; tokens: number; now?: Date }
): Promise<PoolState> {
	const tokens = Math.floor(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicCreditSubOrgTokenWallet requires a positive credit")
	}
	const now = input.now ?? new Date()
	await ensureSubOrgTokenWalletTx(tx, input.subOrgId, now)
	const rows = await tx
		.update(subOrgTokenWallets)
		.set({
			availableTokens: sql`${subOrgTokenWallets.availableTokens} + ${tokens}`,
			updatedAt: now,
		})
		.where(eq(subOrgTokenWallets.subOrgId, input.subOrgId))
		.returning({ availableTokens: subOrgTokenWallets.availableTokens })
	const row = rows[0] as PoolState | undefined
	if (!row) throw new Error("Failed to credit sub-org token inventory")
	return row
}

export async function atomicDebitSubOrgTokenWallet(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { subOrgId: string; tokens: number; now?: Date }
): Promise<PoolState | null> {
	const tokens = Math.floor(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicDebitSubOrgTokenWallet requires a positive debit")
	}
	const now = input.now ?? new Date()
	const rows = await tx
		.update(subOrgTokenWallets)
		.set({
			availableTokens: sql`${subOrgTokenWallets.availableTokens} - ${tokens}`,
			updatedAt: now,
		})
		.where(
			and(
				eq(subOrgTokenWallets.subOrgId, input.subOrgId),
				sql`${subOrgTokenWallets.availableTokens} >= ${tokens}`
			)
		)
		.returning({ availableTokens: subOrgTokenWallets.availableTokens })
	return (rows[0] as PoolState | undefined) ?? null
}
