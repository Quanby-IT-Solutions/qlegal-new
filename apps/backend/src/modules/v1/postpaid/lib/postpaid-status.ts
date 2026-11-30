import { and, eq, inArray, sql } from "drizzle-orm"

import {
	clientTokenWallets,
	enpProfiles,
	postpaidStatements,
	type PostpaidStatementStatus,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	isPostpaidBillingModuleEnabled,
	loadPostpaidDefaultCreditLimitTokens,
} from "@/modules/v1/platform-modules/lib/postpaid-billing-module"

/** Statements whose usage is still owed and so counts against the credit limit. */
export const POSTPAID_UNPAID_STATEMENT_STATUSES: PostpaidStatementStatus[] = [
	"pending_issue",
	"issued",
	"overdue",
]

/** Share of the credit limit at which the ENP is warned once. */
export const POSTPAID_LIMIT_WARNING_RATIO = 0.8

export type PostpaidHeadroom = {
	creditLimitTokens: number
	/** Unbilled usage plus unpaid statements. */
	outstandingTokens: number
	remainingTokens: number
	nearLimit: boolean
	atLimit: boolean
}

export function computePostpaidHeadroom(input: {
	limit: number
	unbilled: number
	outstandingStatementTokens: number
}): PostpaidHeadroom {
	const creditLimitTokens = Math.max(0, Math.floor(input.limit))
	const outstandingTokens =
		Math.max(0, Math.floor(input.unbilled)) +
		Math.max(0, Math.floor(input.outstandingStatementTokens))
	const remainingTokens = Math.max(0, creditLimitTokens - outstandingTokens)
	return {
		creditLimitTokens,
		outstandingTokens,
		remainingTokens,
		nearLimit: outstandingTokens >= creditLimitTokens * POSTPAID_LIMIT_WARNING_RATIO,
		atLimit: remainingTokens <= 0,
	}
}

export function postpaidLimitReachedMessage(
	headroom: Pick<PostpaidHeadroom, "creditLimitTokens" | "remainingTokens">
): string {
	const remaining = headroom.remainingTokens
	return `This would pass your postpaid limit of ${headroom.creditLimitTokens} Qredits (${remaining} Qredit${remaining === 1 ? "" : "s"} left). Request a reload on Profile or pay your open statement, then try again.`
}

/** Sum of `usageTokens` on the wallet's statements that are not yet paid. */
export async function loadUnpaidStatementTokens(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- db or drizzle tx
	executor: any,
	userId: string,
	workspaceSubOrgId: string
): Promise<number> {
	const [row] = await executor
		.select({
			tokens: sql<number>`coalesce(sum(${postpaidStatements.usageTokens}), 0)::int`,
		})
		.from(postpaidStatements)
		.where(
			and(
				eq(postpaidStatements.userId, userId),
				eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId),
				inArray(postpaidStatements.status, POSTPAID_UNPAID_STATEMENT_STATUSES)
			)
		)
	return Number(row?.tokens) || 0
}

export type PostpaidWalletStatus = PostpaidHeadroom & {
	moduleEnabled: boolean
	isEnp: boolean
	suspended: boolean
	/** Module on, ENP, and not suspended: spends may go past the balance. */
	active: boolean
	unbilledTokens: number
	suspendedAt: Date | null
	/** True when the wallet has its own limit instead of the platform default. */
	hasCustomLimit: boolean
	limitWarnedAt: Date | null
}

export function resolvePostpaidActive(input: {
	moduleEnabled: boolean
	isEnp: boolean
	suspendedAt: Date | null
}): boolean {
	return input.moduleEnabled && input.isEnp && !input.suspendedAt
}

export async function loadPostpaidWalletStatus(
	userId: string,
	workspaceSubOrgId: string
): Promise<PostpaidWalletStatus> {
	const { loadWorkspaceBillingInfo, loadFirmPostpaidHeadroom } = await import("./firm-postpaid")
	const [moduleEnabled, defaultLimit, statementTokens, [enp], [wallet], wsInfo] = await Promise.all(
		[
			isPostpaidBillingModuleEnabled(),
			loadPostpaidDefaultCreditLimitTokens(),
			loadUnpaidStatementTokens(db, userId, workspaceSubOrgId),
			(async () =>
				db
					.select({ userId: enpProfiles.userId })
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, userId))
					.limit(1))(),
			(async () =>
				db
					.select({
						postpaidUnbilledTokens: clientTokenWallets.postpaidUnbilledTokens,
						postpaidSuspendedAt: clientTokenWallets.postpaidSuspendedAt,
						postpaidCreditLimitTokens: clientTokenWallets.postpaidCreditLimitTokens,
						postpaidLimitWarnedAt: clientTokenWallets.postpaidLimitWarnedAt,
					})
					.from(clientTokenWallets)
					.where(
						and(
							eq(clientTokenWallets.userId, userId),
							eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
						)
					)
					.limit(1))(),
			loadWorkspaceBillingInfo(workspaceSubOrgId),
		]
	)
	const isEnp = Boolean(enp)
	const suspendedAt = wallet?.postpaidSuspendedAt ?? null
	const unbilledTokens = wallet?.postpaidUnbilledTokens ?? 0

	if (wsInfo?.kind === "firm") {
		const firm = await loadFirmPostpaidHeadroom(db, workspaceSubOrgId)
		return {
			moduleEnabled,
			isEnp,
			suspended: Boolean(suspendedAt),
			active: resolvePostpaidActive({ moduleEnabled, isEnp, suspendedAt }),
			// ENP still sees their own unbilled contribution; headroom is firm-wide.
			unbilledTokens,
			suspendedAt,
			hasCustomLimit: firm.hasCustomLimit,
			limitWarnedAt: firm.limitWarnedAt,
			creditLimitTokens: firm.creditLimitTokens,
			outstandingTokens: firm.outstandingTokens,
			remainingTokens: firm.remainingTokens,
			nearLimit: firm.nearLimit,
			atLimit: firm.atLimit,
		}
	}

	const customLimit = wallet?.postpaidCreditLimitTokens ?? null
	return {
		moduleEnabled,
		isEnp,
		suspended: Boolean(suspendedAt),
		active: resolvePostpaidActive({ moduleEnabled, isEnp, suspendedAt }),
		unbilledTokens,
		suspendedAt,
		hasCustomLimit: customLimit !== null,
		limitWarnedAt: wallet?.postpaidLimitWarnedAt ?? null,
		...computePostpaidHeadroom({
			limit: customLimit ?? defaultLimit,
			unbilled: unbilledTokens,
			outstandingStatementTokens: statementTokens,
		}),
	}
}

/** Same status as {@link loadPostpaidWalletStatus}, read on the caller's connection. */
export async function loadPostpaidWalletStatusOn(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- db or drizzle tx
	executor: any,
	userId: string,
	workspaceSubOrgId: string
): Promise<PostpaidWalletStatus> {
	const { loadWorkspaceBillingInfo, loadFirmPostpaidHeadroom } = await import("./firm-postpaid")
	const moduleEnabled = await isPostpaidBillingModuleEnabled(executor)
	const defaultLimit = await loadPostpaidDefaultCreditLimitTokens(executor)
	const statementTokens = await loadUnpaidStatementTokens(executor, userId, workspaceSubOrgId)
	const [enp] = await executor
		.select({ userId: enpProfiles.userId })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	const [wallet] = await executor
		.select({
			postpaidUnbilledTokens: clientTokenWallets.postpaidUnbilledTokens,
			postpaidSuspendedAt: clientTokenWallets.postpaidSuspendedAt,
			postpaidCreditLimitTokens: clientTokenWallets.postpaidCreditLimitTokens,
			postpaidLimitWarnedAt: clientTokenWallets.postpaidLimitWarnedAt,
		})
		.from(clientTokenWallets)
		.where(
			and(
				eq(clientTokenWallets.userId, userId),
				eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
			)
		)
		.limit(1)
	const wsInfo = await loadWorkspaceBillingInfo(workspaceSubOrgId)
	const isEnp = Boolean(enp)
	const suspendedAt = wallet?.postpaidSuspendedAt ?? null
	const unbilledTokens = wallet?.postpaidUnbilledTokens ?? 0

	if (wsInfo?.kind === "firm") {
		const firm = await loadFirmPostpaidHeadroom(executor, workspaceSubOrgId)
		return {
			moduleEnabled,
			isEnp,
			suspended: Boolean(suspendedAt),
			active: resolvePostpaidActive({ moduleEnabled, isEnp, suspendedAt }),
			unbilledTokens,
			suspendedAt,
			hasCustomLimit: firm.hasCustomLimit,
			limitWarnedAt: firm.limitWarnedAt,
			creditLimitTokens: firm.creditLimitTokens,
			outstandingTokens: firm.outstandingTokens,
			remainingTokens: firm.remainingTokens,
			nearLimit: firm.nearLimit,
			atLimit: firm.atLimit,
		}
	}

	const customLimit = wallet?.postpaidCreditLimitTokens ?? null
	return {
		moduleEnabled,
		isEnp,
		suspended: Boolean(suspendedAt),
		active: resolvePostpaidActive({ moduleEnabled, isEnp, suspendedAt }),
		unbilledTokens,
		suspendedAt,
		hasCustomLimit: customLimit !== null,
		limitWarnedAt: wallet?.postpaidLimitWarnedAt ?? null,
		...computePostpaidHeadroom({
			limit: customLimit ?? defaultLimit,
			unbilled: unbilledTokens,
			outstandingStatementTokens: statementTokens,
		}),
	}
}

export async function isPostpaidActive(
	userId: string,
	workspaceSubOrgId: string
): Promise<boolean> {
	return (await loadPostpaidWalletStatus(userId, workspaceSubOrgId)).active
}
