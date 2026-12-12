import { and, eq, inArray, isNull, sql } from "drizzle-orm"

import {
	clientTokenLedger,
	clientTokenWallets,
	enpProfiles,
	postpaidStatements,
	subOrgs,
	subOrgTokenWallets,
	type PostpaidBillingScope,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { loadPostpaidDefaultCreditLimitTokens } from "@/modules/v1/platform-modules/lib/postpaid-billing-module"
import { enpInFirm } from "@/modules/v1/sub-orgs/lib/firm-scope"

import {
	computePostpaidHeadroom,
	POSTPAID_UNPAID_STATEMENT_STATUSES,
	type PostpaidHeadroom,
} from "./postpaid-status"

export type FirmWorkspaceInfo = {
	firmSubOrgId: string
	ownerId: string
	kind: "firm"
}

export type WorkspaceKindInfo =
	| FirmWorkspaceInfo
	| { firmSubOrgId: string; ownerId: string | null; kind: "personal" }

/** Resolve whether a workspace is a firm (and its owner) or personal. */
export async function loadWorkspaceBillingInfo(
	workspaceSubOrgId: string
): Promise<WorkspaceKindInfo | null> {
	const id = workspaceSubOrgId.trim()
	if (!id) return null
	const [row] = await db
		.select({
			id: subOrgs.id,
			kind: subOrgs.kind,
			ownerId: subOrgs.ownerId,
			deletedAt: subOrgs.deletedAt,
		})
		.from(subOrgs)
		.where(eq(subOrgs.id, id))
		.limit(1)
	if (!row || row.deletedAt) return null
	if (row.kind === "firm") {
		return { firmSubOrgId: row.id, ownerId: row.ownerId, kind: "firm" }
	}
	return { firmSubOrgId: row.id, ownerId: row.ownerId, kind: "personal" }
}

export function billingScopeForWorkspace(kind: "firm" | "personal"): PostpaidBillingScope {
	return kind === "firm" ? "firm" : "personal"
}

/** Parse comma-separated firm sub_org IDs that are never billed for monthly firm Qredits. */
export function parsePostpaidBillingExemptFirmIds(
	raw: string | undefined | null = env.POSTPAID_BILLING_EXEMPT_FIRM_SUB_ORG_IDS
): Set<string> {
	const ids = new Set<string>()
	for (const part of (raw ?? "").split(",")) {
		const id = part.trim()
		if (id) ids.add(id)
	}
	return ids
}

/** True when this firm workspace should never receive a monthly firm postpaid statement. */
export function isPostpaidBillingExemptFirm(firmSubOrgId: string): boolean {
	const id = firmSubOrgId.trim()
	if (!id) return false
	return parsePostpaidBillingExemptFirmIds().has(id)
}

/** Member ENP user ids for a firm (current firmSubOrgId or legacy subOrgId). */
export async function listFirmEnpUserIds(firmSubOrgId: string): Promise<string[]> {
	const rows = await db
		.select({ userId: enpProfiles.userId })
		.from(enpProfiles)
		.where(enpInFirm(firmSubOrgId))
	return rows.map(r => r.userId)
}

/** Sum of postpaid_unbilled_tokens across every wallet on this firm workspace. */
export async function loadFirmUnbilledTokens(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- db or drizzle tx
	executor: any,
	firmSubOrgId: string
): Promise<number> {
	const [row] = await executor
		.select({
			tokens: sql<number>`coalesce(sum(${clientTokenWallets.postpaidUnbilledTokens}), 0)::int`,
		})
		.from(clientTokenWallets)
		.where(eq(clientTokenWallets.workspaceSubOrgId, firmSubOrgId))
	return Number(row?.tokens) || 0
}

/** Unpaid firm-scope statement usage for this firm workspace. */
export async function loadFirmUnpaidStatementTokens(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- db or drizzle tx
	executor: any,
	firmSubOrgId: string
): Promise<number> {
	const [row] = await executor
		.select({
			tokens: sql<number>`coalesce(sum(${postpaidStatements.usageTokens}), 0)::int`,
		})
		.from(postpaidStatements)
		.where(
			and(
				eq(postpaidStatements.workspaceSubOrgId, firmSubOrgId),
				eq(postpaidStatements.billingScope, "firm"),
				inArray(postpaidStatements.status, POSTPAID_UNPAID_STATEMENT_STATUSES)
			)
		)
	return Number(row?.tokens) || 0
}

export async function loadFirmCreditLimitTokens(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- db or drizzle tx
	executor: any,
	firmSubOrgId: string
): Promise<{ limit: number; hasCustomLimit: boolean; limitWarnedAt: Date | null }> {
	const [wallet] = await executor
		.select({
			postpaidCreditLimitTokens: subOrgTokenWallets.postpaidCreditLimitTokens,
			postpaidLimitWarnedAt: subOrgTokenWallets.postpaidLimitWarnedAt,
		})
		.from(subOrgTokenWallets)
		.where(eq(subOrgTokenWallets.subOrgId, firmSubOrgId))
		.limit(1)
	const custom = wallet?.postpaidCreditLimitTokens ?? null
	const defaultLimit = await loadPostpaidDefaultCreditLimitTokens(executor)
	return {
		limit: custom ?? defaultLimit,
		hasCustomLimit: custom !== null,
		limitWarnedAt: wallet?.postpaidLimitWarnedAt ?? null,
	}
}

export async function loadFirmPostpaidHeadroom(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- db or drizzle tx
	executor: any,
	firmSubOrgId: string
): Promise<
	PostpaidHeadroom & {
		unbilledTokens: number
		hasCustomLimit: boolean
		limitWarnedAt: Date | null
	}
> {
	const [unbilled, statementTokens, limitInfo] = await Promise.all([
		loadFirmUnbilledTokens(executor, firmSubOrgId),
		loadFirmUnpaidStatementTokens(executor, firmSubOrgId),
		loadFirmCreditLimitTokens(executor, firmSubOrgId),
	])
	return {
		unbilledTokens: unbilled,
		hasCustomLimit: limitInfo.hasCustomLimit,
		limitWarnedAt: limitInfo.limitWarnedAt,
		...computePostpaidHeadroom({
			limit: limitInfo.limit,
			unbilled,
			outstandingStatementTokens: statementTokens,
		}),
	}
}

/** Ensure a sub_org_token_wallets row exists so firm limit fields can be written. */
export async function ensureFirmTokenWalletRow(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drizzle tx
	tx: any,
	firmSubOrgId: string,
	now = new Date()
): Promise<void> {
	await tx
		.insert(subOrgTokenWallets)
		.values({
			subOrgId: firmSubOrgId,
			availableTokens: 0,
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing()
}

/** Suspend every ENP firm-workspace wallet for this firm. */
export async function suspendFirmMemberWallets(firmSubOrgId: string, now: Date): Promise<string[]> {
	const memberIds = await listFirmEnpUserIds(firmSubOrgId)
	if (memberIds.length === 0) return []
	const lifted = await db
		.update(clientTokenWallets)
		.set({ postpaidSuspendedAt: now, updatedAt: now })
		.where(
			and(
				eq(clientTokenWallets.workspaceSubOrgId, firmSubOrgId),
				inArray(clientTokenWallets.userId, memberIds),
				isNull(clientTokenWallets.postpaidSuspendedAt)
			)
		)
		.returning({ userId: clientTokenWallets.userId })
	return lifted.map(r => r.userId)
}

/** Clear suspension on firm-member firm wallets when no overdue firm statement remains. */
export async function liftFirmMemberSuspensionsIfClear(firmSubOrgId: string): Promise<string[]> {
	const [stillOverdue] = await db
		.select({ id: postpaidStatements.id })
		.from(postpaidStatements)
		.where(
			and(
				eq(postpaidStatements.workspaceSubOrgId, firmSubOrgId),
				eq(postpaidStatements.billingScope, "firm"),
				eq(postpaidStatements.status, "overdue")
			)
		)
		.limit(1)
	if (stillOverdue) return []

	const memberIds = await listFirmEnpUserIds(firmSubOrgId)
	if (memberIds.length === 0) return []
	const lifted = await db
		.update(clientTokenWallets)
		.set({ postpaidSuspendedAt: null, updatedAt: new Date() })
		.where(
			and(
				eq(clientTokenWallets.workspaceSubOrgId, firmSubOrgId),
				inArray(clientTokenWallets.userId, memberIds),
				sql`${clientTokenWallets.postpaidSuspendedAt} is not null`
			)
		)
		.returning({ userId: clientTokenWallets.userId })
	return lifted.map(r => r.userId)
}

export type FirmEnpUsageBreakdown = {
	userId: string
	usageTokens: number
}

/** Per-ENP token totals attached to a firm statement (from ledger). */
export async function loadFirmStatementEnpBreakdown(
	statementId: string
): Promise<FirmEnpUsageBreakdown[]> {
	const typed = await db
		.select({
			userId: clientTokenLedger.userId,
			usageTokens: sql<number>`coalesce(sum(${clientTokenLedger.postpaidTokens}), 0)::int`,
		})
		.from(clientTokenLedger)
		.where(eq(clientTokenLedger.postpaidStatementId, statementId))
		.groupBy(clientTokenLedger.userId)

	return typed
		.map(r => ({ userId: r.userId, usageTokens: Number(r.usageTokens) || 0 }))
		.filter(r => r.usageTokens > 0)
		.toSorted((a, b) => b.usageTokens - a.usageTokens)
}
