import { and, eq, sql } from "drizzle-orm"

import { hypervergeTransactions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	parseHypervergeResultsSnapshot,
	type HypervergeResultsSnapshot,
} from "./hyperverge-results-snapshot"
import { isAdminManualIdentityRaw } from "./manual-identity-txn"

function asRawRecord(raw: unknown): Record<string, unknown> {
	if (raw && typeof raw === "object" && !Array.isArray(raw)) {
		return raw as Record<string, unknown>
	}
	return {}
}

/** Stamp written when Logs / artifacts confirm HyperVerge has no record for this txn id. */
export const HYPERVERGE_TXN_NOT_FOUND = "transaction_not_found" as const

/**
 * SQL: exclude rows stamped HyperVerge-missing (same keys as {@link hypervergeRecordMissing}).
 * Use in admin dashboard pending counts so Overview matches Identity Audit.
 */
export const sqlHypervergeRecordNotMissing = sql`
	coalesce(${hypervergeTransactions.rawResponseJson}->>'lastReconcileSkip', '') <> ${HYPERVERGE_TXN_NOT_FOUND}
	AND coalesce(${hypervergeTransactions.rawResponseJson}->>'kycArtifactsUnavailable', '') <> ${HYPERVERGE_TXN_NOT_FOUND}
`

/** True when Logs already decided HyperVerge has no record for this transaction ID. */
export function hypervergeRecordMissing(raw: unknown): boolean {
	const record = asRawRecord(raw)
	return (
		record.lastReconcileSkip === HYPERVERGE_TXN_NOT_FOUND ||
		record.kycArtifactsUnavailable === HYPERVERGE_TXN_NOT_FOUND
	)
}

/**
 * True when reconcile/artifacts already decided HyperVerge has no record for this ID, or the row
 * is an admin-recorded manual ID (never a HyperVerge transaction).
 */
export function isHypervergeTxnPermanentlySkipped(raw: unknown): boolean {
	const record = asRawRecord(raw)
	return isAdminManualIdentityRaw(record) || hypervergeRecordMissing(record)
}

export async function isHypervergeTxnPermanentlySkippedByHvId(
	hvTransactionId: string
): Promise<boolean> {
	return (await loadHypervergeLogsLookupState(hvTransactionId)).skipped
}

/** Which Results endpoint last returned a KYC payload for this transaction. */
export type HypervergeLogsSource = "output" | "link_kyc"

export type HypervergeLogsLookupState = {
	skipped: boolean
	source: HypervergeLogsSource | null
	/** Link KYC answered "not found" for this ID, so it has no module-level results to read. */
	linkKycModulesAbsent: boolean
	createdAt: Date | null
	snapshot: HypervergeResultsSnapshot | null
}

export function hypervergeLogsSourceFromRaw(raw: unknown): HypervergeLogsSource | null {
	const source = asRawRecord(raw).hvLogsSource
	return source === "output" || source === "link_kyc" ? source : null
}

export async function loadHypervergeLogsLookupState(
	hvTransactionId: string
): Promise<HypervergeLogsLookupState> {
	const [txn] = await db
		.select({
			rawResponseJson: hypervergeTransactions.rawResponseJson,
			createdAt: hypervergeTransactions.createdAt,
			hvResultsJson: hypervergeTransactions.hvResultsJson,
		})
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.hvTransactionId, hvTransactionId))
		.limit(1)
	if (!txn) {
		return {
			skipped: false,
			source: null,
			linkKycModulesAbsent: false,
			createdAt: null,
			snapshot: null,
		}
	}
	return {
		skipped: isHypervergeTxnPermanentlySkipped(txn.rawResponseJson),
		source: hypervergeLogsSourceFromRaw(txn.rawResponseJson),
		linkKycModulesAbsent: asRawRecord(txn.rawResponseJson).hvLinkKycModules === "absent",
		createdAt: txn.createdAt ?? null,
		snapshot: parseHypervergeResultsSnapshot(txn.hvResultsJson),
	}
}

export async function rememberHypervergeLinkKycModulesAbsent(
	hvTransactionId: string
): Promise<void> {
	await db
		.update(hypervergeTransactions)
		.set({
			rawResponseJson: sql`coalesce(${hypervergeTransactions.rawResponseJson}, '{}'::jsonb) || jsonb_build_object('hvLinkKycModules', 'absent'::text)`,
		})
		.where(
			and(
				eq(hypervergeTransactions.hvTransactionId, hvTransactionId),
				sql`coalesce(${hypervergeTransactions.rawResponseJson}->>'hvLinkKycModules', '') <> 'absent'`
			)
		)
}

/** Remember the endpoint that answered so later lookups skip the one that misses. */
export async function rememberHypervergeLogsSource(
	hvTransactionId: string,
	source: HypervergeLogsSource
): Promise<void> {
	await db
		.update(hypervergeTransactions)
		.set({
			rawResponseJson: sql`coalesce(${hypervergeTransactions.rawResponseJson}, '{}'::jsonb) || jsonb_build_object('hvLogsSource', ${source}::text)`,
		})
		.where(
			and(
				eq(hypervergeTransactions.hvTransactionId, hvTransactionId),
				sql`coalesce(${hypervergeTransactions.rawResponseJson}->>'hvLogsSource', '') <> ${source}`
			)
		)
}

/**
 * Permanently stop Logs polls for a HyperVerge ID that does not exist in their dashboard.
 * Merges onto the latest raw_response_json so concurrent ops marks are preserved.
 */
export async function markHypervergeTxnNotFound(hvTransactionId: string): Promise<boolean> {
	const [txn] = await db
		.select({
			id: hypervergeTransactions.id,
			rawResponseJson: hypervergeTransactions.rawResponseJson,
		})
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.hvTransactionId, hvTransactionId))
		.limit(1)

	if (!txn) return false

	const now = new Date()
	const prior = asRawRecord(txn.rawResponseJson)
	await db
		.update(hypervergeTransactions)
		.set({
			rawResponseJson: {
				...prior,
				lastReconcileSkip: HYPERVERGE_TXN_NOT_FOUND,
				lastReconcileSkipAt: now.toISOString(),
				kycArtifactsUnavailable: HYPERVERGE_TXN_NOT_FOUND,
				kycArtifactsUnavailableAt: now.toISOString(),
			},
			updatedAt: now,
		})
		.where(eq(hypervergeTransactions.id, txn.id))

	return true
}

/**
 * Clear a stale `transaction_not_found` skip so admin Sync can re-read HyperVerge after a false miss.
 */
export async function clearHypervergeTxnNotFound(hvTransactionId: string): Promise<boolean> {
	const [txn] = await db
		.select({
			id: hypervergeTransactions.id,
			rawResponseJson: hypervergeTransactions.rawResponseJson,
		})
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.hvTransactionId, hvTransactionId))
		.limit(1)

	if (!txn) return false

	const prior = asRawRecord(txn.rawResponseJson)
	const hadReconcileSkip = prior.lastReconcileSkip === HYPERVERGE_TXN_NOT_FOUND
	const hadArtifactsSkip = prior.kycArtifactsUnavailable === HYPERVERGE_TXN_NOT_FOUND
	if (!hadReconcileSkip && !hadArtifactsSkip) return false

	const next = { ...prior }
	if (hadReconcileSkip) {
		delete next.lastReconcileSkip
		delete next.lastReconcileSkipAt
	}
	if (hadArtifactsSkip) {
		delete next.kycArtifactsUnavailable
		delete next.kycArtifactsUnavailableAt
	}

	await db
		.update(hypervergeTransactions)
		.set({
			rawResponseJson: next,
			updatedAt: new Date(),
		})
		.where(eq(hypervergeTransactions.id, txn.id))

	return true
}
