import { and, eq, sql } from "drizzle-orm"

import { clientTokenWallets, clientWallets, enpWallets } from "@repo/db/schema"

import { loadPostpaidDefaultCreditLimitTokens } from "@/modules/v1/platform-modules/lib/postpaid-billing-module"
import {
	computePostpaidHeadroom,
	loadUnpaidStatementTokens,
} from "@/modules/v1/postpaid/lib/postpaid-status"
import { applyTokenCreditAgainstDebt } from "@/modules/v1/tokens/lib/token-purchase"

type TokenWalletState = { availableTokens: number; tokenDebt: number }

function requireWorkspace(workspaceSubOrgId: string): string {
	const id = workspaceSubOrgId?.trim()
	if (!id) throw new Error("workspaceSubOrgId is required for token wallet operations")
	return id
}

/** Split a spend of `tokens` into the local bonus part (spent first) and the Billeroo part. */
export function splitBonusFirst(
	bonusTokens: number,
	tokens: number
): { fromBonus: number; fromPurchased: number } {
	const spend = Math.max(0, Math.floor(tokens))
	const fromBonus = Math.min(Math.max(0, Math.floor(bonusTokens)), spend)
	return { fromBonus, fromPurchased: spend - fromBonus }
}

/** SQL for a debit of `tokens`: bonus first, then purchased (both floored at 0). */
function bonusFirstDebitSet(tokens: number) {
	return {
		bonusTokens: sql`greatest(${clientTokenWallets.bonusTokens} - ${tokens}, 0)`,
		purchasedTokens: sql`greatest(${clientTokenWallets.purchasedTokens} - greatest(${tokens} - ${clientTokenWallets.bonusTokens}, 0), 0)`,
	}
}

/**
 * PMT-3: atomic token debit — single SQL guarded update.
 * Returns null when balance is insufficient (0 rows updated).
 */
export async function atomicDebitTokenWallet(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { userId: string; workspaceSubOrgId: string; tokens: number; now?: Date }
): Promise<TokenWalletState | null> {
	const tokens = Math.floor(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicDebitTokenWallet requires a positive token debit")
	}
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const now = input.now ?? new Date()
	const rows = await tx
		.update(clientTokenWallets)
		.set({
			availableTokens: sql`${clientTokenWallets.availableTokens} - ${tokens}`,
			...bonusFirstDebitSet(tokens),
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
 * Everything credited here is local-only (signup bonus, admin codes, cancel credits, reversals,
 * firm grants, non-Billeroo purchases), so the part that lands in the balance also counts as
 * `bonusTokens`. Billeroo purchases use `atomicCreditPurchasedTokensPending` instead.
 */
export async function atomicCreditTokenWalletAgainstDebt(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { userId: string; workspaceSubOrgId: string; creditTokens: number; now?: Date }
): Promise<TokenWalletState & { debtRepaid: number; creditedToBalance: number }> {
	const creditTokens = Math.floor(input.creditTokens)
	if (creditTokens <= 0) {
		throw new Error("atomicCreditTokenWalletAgainstDebt requires a positive credit")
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
				bonusTokens: sql`${clientTokenWallets.bonusTokens} + ${applied.creditedToBalance}`,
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
			bonusTokens: applied.creditedToBalance,
			createdAt: now,
			updatedAt: now,
		})
	}

	return applied
}

/**
 * Billeroo purchase: add to `purchasedTokens` only. The Qredits become spendable (move into
 * `availableTokens`) when a Billeroo sync sees AltPayNet has approved the vouchers.
 */
export async function atomicCreditPurchasedTokensPending(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { userId: string; workspaceSubOrgId: string; creditTokens: number; now?: Date }
): Promise<TokenWalletState & { purchasedTokens: number }> {
	const creditTokens = Math.floor(input.creditTokens)
	if (creditTokens <= 0) {
		throw new Error("atomicCreditPurchasedTokensPending requires a positive credit")
	}
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const now = input.now ?? new Date()
	const returning = {
		availableTokens: clientTokenWallets.availableTokens,
		tokenDebt: clientTokenWallets.tokenDebt,
		purchasedTokens: clientTokenWallets.purchasedTokens,
	}
	const rows = await tx
		.update(clientTokenWallets)
		.set({
			purchasedTokens: sql`${clientTokenWallets.purchasedTokens} + ${creditTokens}`,
			updatedAt: now,
		})
		.where(
			and(
				eq(clientTokenWallets.userId, input.userId),
				eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
			)
		)
		.returning(returning)
	if (rows[0]) return rows[0]
	const inserted = await tx
		.insert(clientTokenWallets)
		.values({
			userId: input.userId,
			workspaceSubOrgId,
			availableTokens: 0,
			tokenDebt: 0,
			purchasedTokens: creditTokens,
			createdAt: now,
			updatedAt: now,
		})
		.returning(returning)
	return inserted[0]
}

export type PostpaidDebitResult = TokenWalletState & {
	debitedFromBalance: number
	postpaidTokens: number
	postpaidUnbilledTokens: number
}

/**
 * Split a postpaid spend: balance first (capped by `maxFromBalance`, e.g. bonus plus the
 * purchased Qredits actually redeemed on Billeroo), the rest becomes unbilled usage.
 */
export function splitPostpaidDebit(input: {
	availableTokens: number
	tokens: number
	maxFromBalance?: number | null
}): { debitedFromBalance: number; postpaidTokens: number } {
	const spend = Math.max(0, Math.floor(input.tokens))
	const available = Math.max(0, Math.floor(input.availableTokens))
	const cap =
		input.maxFromBalance == null ? available : Math.max(0, Math.floor(input.maxFromBalance))
	const debitedFromBalance = Math.min(spend, available, cap)
	return { debitedFromBalance, postpaidTokens: spend - debitedFromBalance }
}

type PostpaidDebitInput = {
	userId: string
	workspaceSubOrgId: string
	tokens: number
	maxFromBalance?: number | null
	now?: Date
}

/**
 * Lock the wallet row, spend from the balance (bonus first), and add the remainder to
 * `postpaidUnbilledTokens`. Without `enforceLimit` it never fails for lack of balance; with
 * it, returns null when the unbilled part would exceed the wallet's postpaid credit limit.
 */
export async function atomicApplyPostpaidDebit(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: PostpaidDebitInput & { enforceLimit: true }
): Promise<PostpaidDebitResult | null>
export async function atomicApplyPostpaidDebit(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: PostpaidDebitInput & { enforceLimit?: false }
): Promise<PostpaidDebitResult>
export async function atomicApplyPostpaidDebit(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: PostpaidDebitInput & { enforceLimit?: boolean }
): Promise<PostpaidDebitResult | null> {
	const tokens = Math.floor(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicApplyPostpaidDebit requires a positive token debit")
	}
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const now = input.now ?? new Date()
	const where = and(
		eq(clientTokenWallets.userId, input.userId),
		eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
	)
	const [before] = await tx
		.select({
			availableTokens: clientTokenWallets.availableTokens,
			tokenDebt: clientTokenWallets.tokenDebt,
			postpaidUnbilledTokens: clientTokenWallets.postpaidUnbilledTokens,
			postpaidCreditLimitTokens: clientTokenWallets.postpaidCreditLimitTokens,
		})
		.from(clientTokenWallets)
		.where(where)
		.for("update")
		.limit(1)
	if (!before) {
		throw new Error("atomicApplyPostpaidDebit requires an existing wallet row")
	}

	const { debitedFromBalance, postpaidTokens } = splitPostpaidDebit({
		availableTokens: before.availableTokens,
		tokens,
		maxFromBalance: input.maxFromBalance,
	})

	if (input.enforceLimit && postpaidTokens > 0) {
		const [limit, statementTokens] = await Promise.all([
			before.postpaidCreditLimitTokens == null
				? loadPostpaidDefaultCreditLimitTokens(tx)
				: Promise.resolve(before.postpaidCreditLimitTokens),
			loadUnpaidStatementTokens(tx, input.userId, workspaceSubOrgId),
		])
		const { remainingTokens } = computePostpaidHeadroom({
			limit,
			unbilled: before.postpaidUnbilledTokens,
			outstandingStatementTokens: statementTokens,
		})
		if (postpaidTokens > remainingTokens) return null
	}
	const availableTokens = before.availableTokens - debitedFromBalance
	const postpaidUnbilledTokens = before.postpaidUnbilledTokens + postpaidTokens

	await tx
		.update(clientTokenWallets)
		.set({
			availableTokens,
			postpaidUnbilledTokens,
			...(debitedFromBalance > 0 ? bonusFirstDebitSet(debitedFromBalance) : {}),
			updatedAt: now,
		})
		.where(where)

	return {
		availableTokens,
		tokenDebt: before.tokenDebt,
		debitedFromBalance,
		postpaidTokens,
		postpaidUnbilledTokens,
	}
}

/**
 * Lock the wallet row and take `tokens` (the billed ledger sum) off `postpaidUnbilledTokens`.
 * Usage recorded after the statement cutoff stays unbilled. Returns the amount removed.
 */
export async function atomicMoveUnbilledToStatement(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { userId: string; workspaceSubOrgId: string; tokens: number; now?: Date }
): Promise<number> {
	const tokens = Math.max(0, Math.floor(input.tokens))
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const where = and(
		eq(clientTokenWallets.userId, input.userId),
		eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
	)
	const [before] = await tx
		.select({ postpaidUnbilledTokens: clientTokenWallets.postpaidUnbilledTokens })
		.from(clientTokenWallets)
		.where(where)
		.for("update")
		.limit(1)
	if (!before) return 0
	const moved = Math.min(tokens, Math.max(0, before.postpaidUnbilledTokens))
	if (moved > 0) {
		await tx
			.update(clientTokenWallets)
			.set({
				postpaidUnbilledTokens: before.postpaidUnbilledTokens - moved,
				updatedAt: input.now ?? new Date(),
			})
			.where(where)
	}
	return moved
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
		apply: (before: TokenWalletState) => TokenWalletState & {
			debitedFromBalance: number
			addedToDebt: number
		}
	}
): Promise<TokenWalletState & { debitedFromBalance: number; addedToDebt: number }> {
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
				...(applied.debitedFromBalance > 0 ? bonusFirstDebitSet(applied.debitedFromBalance) : {}),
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
