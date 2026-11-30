import { and, eq, sql } from "drizzle-orm"

import {
	clientProfiles,
	clientTokenWallets,
	clientWallets,
	enpProfiles,
	enpWallets,
	subOrgs,
} from "@repo/db/schema"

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

/** Round to one decimal place so fractional OFW promo Qredits (e.g. 2.5) debit correctly. */
function normalizeQreditAmount(value: number): number {
	const n = Number(value)
	if (!Number.isFinite(n) || n <= 0) return 0
	return Math.round(n * 10) / 10
}

/** Split a spend of `tokens` into the local bonus part (spent first) and the Billeroo part. */
export function splitBonusFirst(
	bonusTokens: number,
	tokens: number
): { fromBonus: number; fromPurchased: number } {
	const spend = normalizeQreditAmount(tokens)
	const fromBonus = Math.min(normalizeQreditAmount(bonusTokens), spend)
	return { fromBonus, fromPurchased: normalizeQreditAmount(spend - fromBonus) }
}

/**
 * Resolve the personal workspace id used as the shared free-Qredit pool.
 * Prefers ENP personal org (canonical pool), then client personal org.
 */
export async function resolvePersonalWorkspaceSubOrgIdTx(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	userId: string
): Promise<string | null> {
	const [enp] = await tx
		.select({ subOrgId: enpProfiles.subOrgId })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	if (enp?.subOrgId) {
		const [org] = await tx
			.select({ id: subOrgs.id, deletedAt: subOrgs.deletedAt, kind: subOrgs.kind })
			.from(subOrgs)
			.where(eq(subOrgs.id, enp.subOrgId))
			.limit(1)
		if (org && !org.deletedAt && org.kind === "personal") return org.id
	}

	const [client] = await tx
		.select({ subOrgId: clientProfiles.subOrgId })
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)
	if (client?.subOrgId) {
		const [org] = await tx
			.select({ id: subOrgs.id, deletedAt: subOrgs.deletedAt, kind: subOrgs.kind })
			.from(subOrgs)
			.where(eq(subOrgs.id, client.subOrgId))
			.limit(1)
		if (org && !org.deletedAt && org.kind === "personal") return org.id
	}
	return null
}

async function ensureWalletRow(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	userId: string,
	workspaceSubOrgId: string,
	now: Date
): Promise<void> {
	await tx
		.insert(clientTokenWallets)
		.values({
			userId,
			workspaceSubOrgId,
			availableTokens: 0,
			tokenDebt: 0,
			bonusTokens: 0,
			purchasedTokens: 0,
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing()
}

/**
 * Lock the personal wallet row that holds shared free Qredits.
 * Creates the row when missing (requires a resolvable personal workspace).
 */
export async function lockSharedBonusPool(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	userId: string,
	now = new Date()
): Promise<{ personalWorkspaceSubOrgId: string; bonusTokens: number }> {
	const personalWorkspaceSubOrgId = await resolvePersonalWorkspaceSubOrgIdTx(tx, userId)
	if (!personalWorkspaceSubOrgId) {
		throw new Error("lockSharedBonusPool: user has no personal workspace for shared free Qredits")
	}
	await ensureWalletRow(tx, userId, personalWorkspaceSubOrgId, now)
	const [row] = await tx
		.select({ bonusTokens: clientTokenWallets.bonusTokens })
		.from(clientTokenWallets)
		.where(
			and(
				eq(clientTokenWallets.userId, userId),
				eq(clientTokenWallets.workspaceSubOrgId, personalWorkspaceSubOrgId)
			)
		)
		.for("update")
		.limit(1)
	return {
		personalWorkspaceSubOrgId,
		bonusTokens: Math.max(0, row?.bonusTokens ?? 0),
	}
}

/** Read shared free Qredits without locking (for balance display / prep). */
export async function loadSharedBonusTokens(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx or db
	tx: any,
	userId: string
): Promise<number> {
	const personalWorkspaceSubOrgId = await resolvePersonalWorkspaceSubOrgIdTx(tx, userId)
	if (!personalWorkspaceSubOrgId) return 0
	const [row] = await tx
		.select({ bonusTokens: clientTokenWallets.bonusTokens })
		.from(clientTokenWallets)
		.where(
			and(
				eq(clientTokenWallets.userId, userId),
				eq(clientTokenWallets.workspaceSubOrgId, personalWorkspaceSubOrgId)
			)
		)
		.limit(1)
	return Math.max(0, row?.bonusTokens ?? 0)
}

/**
 * After shared bonus or purchased changes: set every wallet's availableTokens to
 * purchasedTokens + sharedBonus (Billeroo sync may further clamp personal purchased).
 * Keeps bonus_tokens only on the personal pool wallet.
 */
export async function recomputeAvailableWithSharedBonus(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	userId: string,
	sharedBonus: number,
	personalWorkspaceSubOrgId: string,
	now = new Date()
): Promise<void> {
	const bonus = Math.max(0, Math.floor(sharedBonus))
	await tx
		.update(clientTokenWallets)
		.set({
			availableTokens: sql`${clientTokenWallets.purchasedTokens} + ${bonus}`,
			bonusTokens: sql`case when ${clientTokenWallets.workspaceSubOrgId} = ${personalWorkspaceSubOrgId} then ${bonus} else 0 end`,
			updatedAt: now,
		})
		.where(eq(clientTokenWallets.userId, userId))
}

/**
 * Set personal bonus and zero firm bonus, then recompute available on all wallets.
 */
async function writeSharedBonusAndRecompute(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: {
		userId: string
		personalWorkspaceSubOrgId: string
		bonusTokens: number
		now: Date
	}
): Promise<void> {
	const bonus = Math.max(0, Math.floor(input.bonusTokens))
	await recomputeAvailableWithSharedBonus(
		tx,
		input.userId,
		bonus,
		input.personalWorkspaceSubOrgId,
		input.now
	)
}

/**
 * Credit free Qredits into the shared personal pool (and repay debt on the target wallet).
 * `workspaceSubOrgId` is the wallet whose debt is repaid; bonus always lands on personal.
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

	const pool = await lockSharedBonusPool(tx, input.userId, now)
	const personalId = pool.personalWorkspaceSubOrgId

	if (workspaceSubOrgId !== personalId) {
		await ensureWalletRow(tx, input.userId, workspaceSubOrgId, now)
		await tx
			.select({ userId: clientTokenWallets.userId })
			.from(clientTokenWallets)
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.for("update")
			.limit(1)
	}

	const [target] = await tx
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
		.limit(1)

	const base = target ?? { availableTokens: 0, tokenDebt: 0 }
	const applied = applyTokenCreditAgainstDebt({
		availableTokens: base.availableTokens,
		tokenDebt: base.tokenDebt,
		creditTokens,
	})

	if (applied.debtRepaid > 0) {
		await tx
			.update(clientTokenWallets)
			.set({
				tokenDebt: applied.tokenDebt,
				updatedAt: now,
			})
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
	}

	const nextBonus = pool.bonusTokens + applied.creditedToBalance
	await writeSharedBonusAndRecompute(tx, {
		userId: input.userId,
		personalWorkspaceSubOrgId: personalId,
		bonusTokens: nextBonus,
		now,
	})

	const [after] = await tx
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
		.limit(1)

	return {
		availableTokens: after?.availableTokens ?? applied.availableTokens,
		tokenDebt: after?.tokenDebt ?? applied.tokenDebt,
		debtRepaid: applied.debtRepaid,
		creditedToBalance: applied.creditedToBalance,
	}
}

/**
 * PMT-3: atomic token debit — shared free first (personal pool), then purchased on the
 * active workspace. Returns null when balance is insufficient.
 */
export async function atomicDebitTokenWallet(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	input: { userId: string; workspaceSubOrgId: string; tokens: number; now?: Date }
): Promise<(TokenWalletState & { fromBonus: number; fromPurchased: number }) | null> {
	const tokens = normalizeQreditAmount(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicDebitTokenWallet requires a positive token debit")
	}
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const now = input.now ?? new Date()

	const pool = await lockSharedBonusPool(tx, input.userId, now)
	if (workspaceSubOrgId !== pool.personalWorkspaceSubOrgId) {
		await ensureWalletRow(tx, input.userId, workspaceSubOrgId, now)
		await tx
			.select({ userId: clientTokenWallets.userId })
			.from(clientTokenWallets)
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.for("update")
			.limit(1)
	}

	const [wallet] = await tx
		.select({
			availableTokens: clientTokenWallets.availableTokens,
			tokenDebt: clientTokenWallets.tokenDebt,
			purchasedTokens: clientTokenWallets.purchasedTokens,
		})
		.from(clientTokenWallets)
		.where(
			and(
				eq(clientTokenWallets.userId, input.userId),
				eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
			)
		)
		.limit(1)

	if (!wallet || wallet.availableTokens < tokens) return null

	const { fromBonus, fromPurchased } = splitBonusFirst(pool.bonusTokens, tokens)
	if (wallet.purchasedTokens < fromPurchased) return null

	if (fromPurchased > 0) {
		await tx
			.update(clientTokenWallets)
			.set({
				purchasedTokens: wallet.purchasedTokens - fromPurchased,
				updatedAt: now,
			})
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
	}

	const nextBonus = pool.bonusTokens - fromBonus
	await writeSharedBonusAndRecompute(tx, {
		userId: input.userId,
		personalWorkspaceSubOrgId: pool.personalWorkspaceSubOrgId,
		bonusTokens: nextBonus,
		now,
	})

	const [after] = await tx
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
		.limit(1)

	return {
		availableTokens: after?.availableTokens ?? wallet.availableTokens - tokens,
		tokenDebt: after?.tokenDebt ?? wallet.tokenDebt,
		fromBonus,
		fromPurchased,
	}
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
	const personalId =
		(await resolvePersonalWorkspaceSubOrgIdTx(tx, input.userId)) ?? workspaceSubOrgId
	if (rows[0]) {
		const shared = await loadSharedBonusTokens(tx, input.userId)
		await recomputeAvailableWithSharedBonus(tx, input.userId, shared, personalId, now)
		const [after] = await tx
			.select(returning)
			.from(clientTokenWallets)
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.limit(1)
		return after ?? rows[0]
	}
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
	const shared = await loadSharedBonusTokens(tx, input.userId)
	await recomputeAvailableWithSharedBonus(tx, input.userId, shared, personalId, now)
	const [after] = await tx
		.select(returning)
		.from(clientTokenWallets)
		.where(
			and(
				eq(clientTokenWallets.userId, input.userId),
				eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
			)
		)
		.limit(1)
	return after ?? inserted[0]
}

export type PostpaidDebitResult = TokenWalletState & {
	debitedFromBalance: number
	postpaidTokens: number
	postpaidUnbilledTokens: number
	fromBonus?: number
}

/**
 * Split a postpaid spend: balance first (capped by `maxFromBalance`, e.g. shared bonus),
 * the rest becomes unbilled usage.
 */
export function splitPostpaidDebit(input: {
	availableTokens: number
	tokens: number
	maxFromBalance?: number | null
}): { debitedFromBalance: number; postpaidTokens: number } {
	const spend = Math.max(0, Math.floor(input.tokens))
	const available = Math.max(0, Math.floor(input.availableTokens))
	const cap =
		input.maxFromBalance === null || input.maxFromBalance === undefined
			? available
			: Math.max(0, Math.floor(input.maxFromBalance))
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
 * Lock shared bonus + wallet, spend from balance (shared free first), remainder to unbilled.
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
	const tokens = normalizeQreditAmount(input.tokens)
	if (tokens <= 0) {
		throw new Error("atomicApplyPostpaidDebit requires a positive token debit")
	}
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const now = input.now ?? new Date()

	const pool = await lockSharedBonusPool(tx, input.userId, now)
	if (workspaceSubOrgId !== pool.personalWorkspaceSubOrgId) {
		await ensureWalletRow(tx, input.userId, workspaceSubOrgId, now)
		await tx
			.select({ userId: clientTokenWallets.userId })
			.from(clientTokenWallets)
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.for("update")
			.limit(1)
	}

	const where = and(
		eq(clientTokenWallets.userId, input.userId),
		eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
	)
	const [before] = await tx
		.select({
			availableTokens: clientTokenWallets.availableTokens,
			tokenDebt: clientTokenWallets.tokenDebt,
			purchasedTokens: clientTokenWallets.purchasedTokens,
			postpaidUnbilledTokens: clientTokenWallets.postpaidUnbilledTokens,
			postpaidCreditLimitTokens: clientTokenWallets.postpaidCreditLimitTokens,
		})
		.from(clientTokenWallets)
		.where(where)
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
		const [ws] = await tx
			.select({ kind: subOrgs.kind })
			.from(subOrgs)
			.where(eq(subOrgs.id, workspaceSubOrgId))
			.limit(1)
		if (ws?.kind === "firm") {
			const { loadFirmPostpaidHeadroom } = await import("@/modules/v1/postpaid/lib/firm-postpaid")
			const firmHeadroom = await loadFirmPostpaidHeadroom(tx, workspaceSubOrgId)
			// Accrual is about to add postpaidTokens to firm unbilled; compare against remaining.
			if (postpaidTokens > firmHeadroom.remainingTokens) return null
		} else {
			const [limit, statementTokens] = await Promise.all([
				before.postpaidCreditLimitTokens === null || before.postpaidCreditLimitTokens === undefined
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
	}

	const { fromBonus, fromPurchased } = splitBonusFirst(pool.bonusTokens, debitedFromBalance)
	if (before.purchasedTokens < fromPurchased) {
		// Cap purchased debit to what's available; remainder must come from bonus already counted.
		return null
	}

	if (fromPurchased > 0) {
		await tx
			.update(clientTokenWallets)
			.set({
				purchasedTokens: before.purchasedTokens - fromPurchased,
				updatedAt: now,
			})
			.where(where)
	}

	const nextBonus = pool.bonusTokens - fromBonus
	await writeSharedBonusAndRecompute(tx, {
		userId: input.userId,
		personalWorkspaceSubOrgId: pool.personalWorkspaceSubOrgId,
		bonusTokens: nextBonus,
		now,
	})

	const postpaidUnbilledTokens = before.postpaidUnbilledTokens + postpaidTokens
	await tx
		.update(clientTokenWallets)
		.set({
			postpaidUnbilledTokens,
			updatedAt: now,
		})
		.where(where)

	const [after] = await tx
		.select({
			availableTokens: clientTokenWallets.availableTokens,
			tokenDebt: clientTokenWallets.tokenDebt,
		})
		.from(clientTokenWallets)
		.where(where)
		.limit(1)

	return {
		availableTokens: after?.availableTokens ?? before.availableTokens - debitedFromBalance,
		tokenDebt: after?.tokenDebt ?? before.tokenDebt,
		debitedFromBalance,
		postpaidTokens,
		postpaidUnbilledTokens,
		fromBonus,
	}
}

/**
 * Lock the wallet row and take `tokens` (the billed ledger sum) off `postpaidUnbilledTokens`.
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
 * Session charge that may spill into debt — uses shared free pool for the balance portion.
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
): Promise<
	TokenWalletState & { debitedFromBalance: number; addedToDebt: number; fromBonus: number }
> {
	const workspaceSubOrgId = requireWorkspace(input.workspaceSubOrgId)
	const now = input.now ?? new Date()

	const pool = await lockSharedBonusPool(tx, input.userId, now)
	if (workspaceSubOrgId !== pool.personalWorkspaceSubOrgId) {
		await ensureWalletRow(tx, input.userId, workspaceSubOrgId, now)
		await tx
			.select({ userId: clientTokenWallets.userId })
			.from(clientTokenWallets)
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.for("update")
			.limit(1)
	}

	const [before] = await tx
		.select({
			availableTokens: clientTokenWallets.availableTokens,
			tokenDebt: clientTokenWallets.tokenDebt,
			purchasedTokens: clientTokenWallets.purchasedTokens,
		})
		.from(clientTokenWallets)
		.where(
			and(
				eq(clientTokenWallets.userId, input.userId),
				eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
			)
		)
		.limit(1)

	const base = before ?? { availableTokens: 0, tokenDebt: 0, purchasedTokens: 0 }
	const applied = input.apply({
		availableTokens: base.availableTokens,
		tokenDebt: base.tokenDebt,
	})

	const { fromBonus, fromPurchased } = splitBonusFirst(pool.bonusTokens, applied.debitedFromBalance)

	if (before) {
		await tx
			.update(clientTokenWallets)
			.set({
				tokenDebt: applied.tokenDebt,
				purchasedTokens: Math.max(0, base.purchasedTokens - fromPurchased),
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
			availableTokens: 0,
			tokenDebt: applied.tokenDebt,
			purchasedTokens: 0,
			createdAt: now,
			updatedAt: now,
		})
	}

	const nextBonus = pool.bonusTokens - fromBonus
	await writeSharedBonusAndRecompute(tx, {
		userId: input.userId,
		personalWorkspaceSubOrgId: pool.personalWorkspaceSubOrgId,
		bonusTokens: nextBonus,
		now,
	})

	const [after] = await tx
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
		.limit(1)

	return {
		availableTokens: after?.availableTokens ?? applied.availableTokens,
		tokenDebt: after?.tokenDebt ?? applied.tokenDebt,
		debitedFromBalance: applied.debitedFromBalance,
		addedToDebt: applied.addedToDebt,
		fromBonus,
	}
}
