import { eq, sql } from "drizzle-orm"

import { hypervergeTransactions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { extractHypervergeApplicationStatus } from "./extract-hyperverge-application-status"

/** `default` mirrors a plain Logs lookup; `modules` is the Link KYC per-module (dedupe) lookup. */
export type HypervergeResultsSlot = "default" | "modules"

export type HypervergeResultsSnapshotEntry = {
	logs: { status: string; result?: Record<string, unknown> }
	/** ISO time of the HyperVerge fetch; signed image URLs inside `logs` expire after it. */
	at: string
	source?: "output" | "link_kyc"
}

export type HypervergeResultsSnapshot = Partial<
	Record<HypervergeResultsSlot, HypervergeResultsSnapshotEntry>
>

const FINAL_STATUSES = new Set([
	"auto_approved",
	"autoapproved",
	"approved",
	"manually_approved",
	"manuallyapproved",
	"auto_declined",
	"autodeclined",
	"declined",
	"manually_declined",
	"manuallydeclined",
	"rejected",
])

/** HyperVerge will not change these on its own; only a reviewer decision (new webhook) can. */
export function isFinalHypervergeApplicationStatus(status: string | null | undefined): boolean {
	if (!status) return false
	return FINAL_STATUSES.has(status.toLowerCase().trim().replace(/\s+/g, "_"))
}

export function logsHaveFinalApplicationStatus(logs: unknown): boolean {
	return isFinalHypervergeApplicationStatus(extractHypervergeApplicationStatus(logs))
}

const REVIEW_STATUSES = new Set(["needs_review", "manual_review", "needsreview"])

/**
 * HyperVerge's Results payload only changes when the workflow is relaunched or a reviewer decides,
 * and a reviewer decision arrives by webhook (which clears the snapshot). Only in-flight statuses
 * such as `started` or `kyc_in_progress` are not worth storing.
 */
export function isSettledHypervergeApplicationStatus(status: string | null | undefined): boolean {
	if (!status) return false
	if (isFinalHypervergeApplicationStatus(status)) return true
	return REVIEW_STATUSES.has(status.toLowerCase().trim().replace(/\s+/g, "_"))
}

export function logsHaveSettledApplicationStatus(logs: unknown): boolean {
	return isSettledHypervergeApplicationStatus(extractHypervergeApplicationStatus(logs))
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

function parseEntry(value: unknown): HypervergeResultsSnapshotEntry | undefined {
	if (!isRecord(value) || !isRecord(value.logs) || typeof value.at !== "string") return undefined
	if (typeof value.logs.status !== "string") return undefined
	return value as HypervergeResultsSnapshotEntry
}

export function parseHypervergeResultsSnapshot(raw: unknown): HypervergeResultsSnapshot | null {
	if (!isRecord(raw)) return null
	const snapshot: HypervergeResultsSnapshot = {}
	const def = parseEntry(raw.default)
	const modules = parseEntry(raw.modules)
	if (def) snapshot.default = def
	if (modules) snapshot.modules = modules
	return def || modules ? snapshot : null
}

export async function saveHypervergeResultsSnapshot(
	hvTransactionId: string,
	slot: HypervergeResultsSlot,
	entry: Omit<HypervergeResultsSnapshotEntry, "at">,
	now = new Date()
): Promise<void> {
	const value: HypervergeResultsSnapshotEntry = { ...entry, at: now.toISOString() }
	await db
		.update(hypervergeTransactions)
		.set({
			hvResultsJson: sql`coalesce(${hypervergeTransactions.hvResultsJson}, '{}'::jsonb) || jsonb_build_object(${slot}::text, ${JSON.stringify(value)}::jsonb)`,
			hvResultsFetchedAt: now,
		})
		.where(eq(hypervergeTransactions.hvTransactionId, hvTransactionId))
}
