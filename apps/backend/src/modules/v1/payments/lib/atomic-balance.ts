import { and, eq, sql } from "drizzle-orm"

import {
	clientTokenWallets,
	clientWallets,
	enpWallets,
	globalProfileQreditLedger,
	globalProfileQreditWallets,
	users,
} from "@repo/db/schema"

import { applyTokenCreditAgainstDebt } from "@/modules/v1/tokens/lib/token-purchase"

type TokenWalletState = { availableTokens: number; tokenDebt: number }
type TokenWalletScope = "global_profile" | "workspace"
type TokenWalletInput = {
	userId: string
	workspaceSubOrgId: string
	now?: Date
	walletScope?: TokenWalletScope
	sourcePlatformId?: string | null
	entryType?: string
	metadata?: Record<string, unknown>
}

function requireWorkspace(workspaceSubOrgId: string): string {
	const id = workspaceSubOrgId?.trim()
	if (!id) throw new Error("workspaceSubOrgId is required for token wallet operations")
	return id
}

async function resolveGlobalProfileIdForWallet(tx: any, userId: string): Promise<string | null> {
	const [user] = await tx
		.select({ globalProfileId: users.globalProfileId })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	return user?.globalProfileId ?? null
}

async function appendGlobalQreditLedger(
	tx: any,
	input: {
		globalProfileId: string
		amount: number
		entryType: string
		actorUserId: string
		sourcePlatformId?: string | null
		metadata?: Record<string, unknown>
		now: Date
	}
) {
	await tx.insert(globalProfileQreditLedger).values({
		globalProfileId: input.globalProfileId,
		sourcePlatformId: input.sourcePlatformId ?? null,
		actorUserId: input.actorUserId,
		amount: input.amount,
		entryType: input.entryType,
		metadata: input.metadata ?? {},
		createdAt: input.now,
	})
}

/**
 * PMT-3: atomic token debit — single SQL guarded update.
 * Returns null when balance is insufficient (0 rows updated).
 */
export async function atomicDebitTokenWallet(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: TokenWalletInput & { tokens: number }
): Promise<TokenWalletState | null> {
	const tokens = Math.floor(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicDebitTokenWallet requires a positive token debit")
	}
	if (input.walletScope !== "workspace") {
		const globalProfileId = await resolveGlobalProfileIdForWallet(tx, input.userId)
		if (globalProfileId) {
			const now = input.now ?? new Date()
			const rows = await tx
				.update(globalProfileQreditWallets)
				.set({
					availableTokens: sql`${globalProfileQreditWallets.availableTokens} - ${tokens}`,
					updatedAt: now,
				})
				.where(
					and(
						eq(globalProfileQreditWallets.globalProfileId, globalProfileId),
						sql`${globalProfileQreditWallets.availableTokens} >= ${tokens}`
					)
				)
				.returning({
					availableTokens: globalProfileQreditWallets.availableTokens,
					tokenDebt: globalProfileQreditWallets.tokenDebt,
				})
			const row = rows[0] ?? null
			if (row) {
				await appendGlobalQreditLedger(tx, {
					globalProfileId,
					amount: -tokens,
					entryType: input.entryType ?? "debit",
					actorUserId: input.userId,
					sourcePlatformId: input.sourcePlatformId,
					metadata: input.metadata,
					now,
				})
			}
			return row
		}
	}
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const now = input.now ?? new Date()
	const rows = await tx
		.update(clientTokenWallets)
		.set({
			availableTokens: sql`${clientTokenWallets.availableTokens} - ${tokens}`,
			updatedAt: now,
		})
		.where(
			and(
				eq(clientTokenWallets.userId, input.userId),
				eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId),
				sql`${clientTokenWallets.availableTokens} >= ${tokens}`
			)
		)
		.returning({
			availableTokens: clientTokenWallets.availableTokens,
			tokenDebt: clientTokenWallets.tokenDebt,
		})
	return rows[0] ?? null
}

/**
 * PMT-3: lock token wallet row, apply debt-aware credit, write absolute result.
 * Prefer this for purchase credits that may repay tokenDebt.
 */
export async function atomicCreditTokenWalletAgainstDebt(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: TokenWalletInput & { creditTokens: number }
): Promise<TokenWalletState & { debtRepaid: number; creditedToBalance: number }> {
	const creditTokens = Math.floor(input.creditTokens)
	if (creditTokens <= 0) {
		throw new Error("atomicCreditTokenWalletAgainstDebt requires a positive credit")
	}
	if (input.walletScope !== "workspace") {
		const globalProfileId = await resolveGlobalProfileIdForWallet(tx, input.userId)
		if (globalProfileId) {
			const now = input.now ?? new Date()
			const [before] = await tx
				.select({
					availableTokens: globalProfileQreditWallets.availableTokens,
					tokenDebt: globalProfileQreditWallets.tokenDebt,
				})
				.from(globalProfileQreditWallets)
				.where(eq(globalProfileQreditWallets.globalProfileId, globalProfileId))
				.for("update")
				.limit(1)
			const base = before ?? { availableTokens: 0, tokenDebt: 0 }
			const applied = applyTokenCreditAgainstDebt({
				availableTokens: base.availableTokens,
				tokenDebt: base.tokenDebt,
				creditTokens,
			})
			if (before) {
				await tx
					.update(globalProfileQreditWallets)
					.set({
						availableTokens: applied.availableTokens,
						tokenDebt: applied.tokenDebt,
						updatedAt: now,
					})
					.where(eq(globalProfileQreditWallets.globalProfileId, globalProfileId))
			} else {
				await tx.insert(globalProfileQreditWallets).values({
					globalProfileId,
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
					createdAt: now,
					updatedAt: now,
				})
			}
			await appendGlobalQreditLedger(tx, {
				globalProfileId,
				amount: creditTokens,
				entryType: input.entryType ?? "credit",
				actorUserId: input.userId,
				sourcePlatformId: input.sourcePlatformId,
				metadata: input.metadata,
				now,
			})
			return applied
		}
	}
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const now = input.now ?? new Date()
	const [before] = await tx
		.select({
			availableTokens: clientTokenWallets.availableTokens,
			tokenDebt: clientTokenWallets.tokenDebt,
		})
		.from(clientTokenWallets)
		.where(
			and(
				eq(clientTokenWallets.userId, input.userId),
				eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
			)
		)
		.for("update")
		.limit(1)

	const base = before ?? { availableTokens: 0, tokenDebt: 0 }
	const applied = applyTokenCreditAgainstDebt({
		availableTokens: base.availableTokens,
		tokenDebt: base.tokenDebt,
		creditTokens,
	})

	if (before) {
		await tx
			.update(clientTokenWallets)
			.set({
				availableTokens: applied.availableTokens,
				tokenDebt: applied.tokenDebt,
				updatedAt: now,
			})
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
	} else {
		await tx.insert(clientTokenWallets).values({
			userId: input.userId,
			workspaceSubOrgId,
			availableTokens: applied.availableTokens,
			tokenDebt: applied.tokenDebt,
			createdAt: now,
			updatedAt: now,
		})
	}

	return applied
}

/** PMT-3: atomic PHP wallet debit/credit via guarded SQL. */
export async function atomicAdjustClientWalletPhp(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { userId: string; workspaceSubOrgId: string; deltaPhp: number; now?: Date }
): Promise<number | null> {
	const delta = Math.floor(input.deltaPhp)
	if (delta === 0) return null
	const now = input.now ?? new Date()
	const workspaceSubOrgId = input.workspaceSubOrgId

	if (delta < 0) {
		const debit = Math.abs(delta)
		const rows = await tx
			.update(clientWallets)
			.set({
				availableBalancePhp: sql`${clientWallets.availableBalancePhp} - ${debit}`,
				updatedAt: now,
			})
			.where(
				and(
					eq(clientWallets.userId, input.userId),
					eq(clientWallets.workspaceSubOrgId, workspaceSubOrgId),
					sql`${clientWallets.availableBalancePhp} >= ${debit}`
				)
			)
			.returning({ availableBalancePhp: clientWallets.availableBalancePhp })
		return rows[0]?.availableBalancePhp ?? null
	}

	const rows = await tx
		.update(clientWallets)
		.set({
			availableBalancePhp: sql`${clientWallets.availableBalancePhp} + ${delta}`,
			updatedAt: now,
		})
		.where(
			and(
				eq(clientWallets.userId, input.userId),
				eq(clientWallets.workspaceSubOrgId, workspaceSubOrgId)
			)
		)
		.returning({ availableBalancePhp: clientWallets.availableBalancePhp })
	return rows[0]?.availableBalancePhp ?? null
}

/** PMT-3: atomic ENP PHP wallet debit/credit via guarded SQL. */
export async function atomicAdjustEnpWalletPhp(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	/** `allowNegative`: receivables (amount owed by the ENP) may push the balance below zero. */
	input: { userId: string; deltaPhp: number; now?: Date; allowNegative?: boolean }
): Promise<number | null> {
	const delta = Math.floor(input.deltaPhp)
	if (delta === 0) return null
	const now = input.now ?? new Date()

	if (delta < 0) {
		const debit = Math.abs(delta)
		const rows = await tx
			.update(enpWallets)
			.set({
				availableBalancePhp: sql`${enpWallets.availableBalancePhp} - ${debit}`,
				updatedAt: now,
			})
			.where(
				input.allowNegative
					? eq(enpWallets.userId, input.userId)
					: and(
							eq(enpWallets.userId, input.userId),
							sql`${enpWallets.availableBalancePhp} >= ${debit}`
						)
			)
			.returning({ availableBalancePhp: enpWallets.availableBalancePhp })
		return rows[0]?.availableBalancePhp ?? null
	}

	const rows = await tx
		.update(enpWallets)
		.set({
			availableBalancePhp: sql`${enpWallets.availableBalancePhp} + ${delta}`,
			updatedAt: now,
		})
		.where(eq(enpWallets.userId, input.userId))
		.returning({ availableBalancePhp: enpWallets.availableBalancePhp })
	return rows[0]?.availableBalancePhp ?? null
}

/**
 * PMT-3: lock token wallet then apply a session charge that may spill into debt.
 */
export async function atomicApplySessionTokenDebit(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: {
		userId: string
		workspaceSubOrgId: string
		chargeTokens: number
		now?: Date
		walletScope?: TokenWalletScope
		sourcePlatformId?: string | null
		entryType?: string
		metadata?: Record<string, unknown>
		apply: (before: TokenWalletState) => TokenWalletState & {
			debitedFromBalance: number
			addedToDebt: number
		}
	}
): Promise<TokenWalletState & { debitedFromBalance: number; addedToDebt: number }> {
	if (input.walletScope !== "workspace") {
		const globalProfileId = await resolveGlobalProfileIdForWallet(tx, input.userId)
		if (globalProfileId) {
			const now = input.now ?? new Date()
			const [before] = await tx
				.select({
					availableTokens: globalProfileQreditWallets.availableTokens,
					tokenDebt: globalProfileQreditWallets.tokenDebt,
				})
				.from(globalProfileQreditWallets)
				.where(eq(globalProfileQreditWallets.globalProfileId, globalProfileId))
				.for("update")
				.limit(1)
			const base = before ?? { availableTokens: 0, tokenDebt: 0 }
			const applied = input.apply(base)
			if (before) {
				await tx
					.update(globalProfileQreditWallets)
					.set({
						availableTokens: applied.availableTokens,
						tokenDebt: applied.tokenDebt,
						updatedAt: now,
					})
					.where(eq(globalProfileQreditWallets.globalProfileId, globalProfileId))
			} else {
				await tx.insert(globalProfileQreditWallets).values({
					globalProfileId,
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
					createdAt: now,
					updatedAt: now,
				})
			}
			await appendGlobalQreditLedger(tx, {
				globalProfileId,
				amount: -Math.floor(input.chargeTokens),
				entryType: input.entryType ?? "session_fee",
				actorUserId: input.userId,
				sourcePlatformId: input.sourcePlatformId,
				metadata: input.metadata,
				now,
			})
			return applied
		}
	}
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const now = input.now ?? new Date()
	const [before] = await tx
		.select({
			availableTokens: clientTokenWallets.availableTokens,
			tokenDebt: clientTokenWallets.tokenDebt,
		})
		.from(clientTokenWallets)
		.where(
			and(
				eq(clientTokenWallets.userId, input.userId),
				eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
			)
		)
		.for("update")
		.limit(1)

	const base = before ?? { availableTokens: 0, tokenDebt: 0 }
	const applied = input.apply(base)

	if (before) {
		await tx
			.update(clientTokenWallets)
			.set({
				availableTokens: applied.availableTokens,
				tokenDebt: applied.tokenDebt,
				updatedAt: now,
			})
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
	} else {
		await tx.insert(clientTokenWallets).values({
			userId: input.userId,
			workspaceSubOrgId,
			availableTokens: applied.availableTokens,
			tokenDebt: applied.tokenDebt,
			createdAt: now,
			updatedAt: now,
		})
	}

	return applied
}
