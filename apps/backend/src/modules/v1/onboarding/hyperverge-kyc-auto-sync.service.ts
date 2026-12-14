import { Injectable, Logger, Optional } from "@nestjs/common"
import { eq, sql } from "drizzle-orm"

import { hypervergeTransactions } from "@repo/db/schema"

import { sleepMs } from "@/services/hyperverge/hyperverge-kyc-logs-retry"
import { db } from "@/common/database/database.client"

import { HypervergeManualReviewSyncService } from "./hyperverge-manual-review-sync.service"
import { KycDecisionNoticeService } from "./kyc-decision-notice.service"
import {
	KYC_AUTO_SYNC_BATCH,
	KYC_AUTO_SYNC_PACE_MS,
	kycAutoSyncBackoffMs,
} from "./lib/kyc-auto-sync"

type ClaimedRow = {
	id: string
	user_id: string
	hv_transaction_id: string
	status: string
	created_at: Date | string
	auto_sync_attempts: number | null
}

export type HypervergeKycAutoSyncRunResult = {
	claimed: number
	applied: number
	waiting: number
	failed: number
}

/**
 * Polls HyperVerge for needs_review and started rows that have no terminal decision.
 * The claim is `FOR UPDATE SKIP LOCKED`, so two backends do not call HyperVerge for the same row.
 */
@Injectable()
export class HypervergeKycAutoSyncService {
	private readonly log = new Logger(HypervergeKycAutoSyncService.name)

	constructor(
		private readonly sync: HypervergeManualReviewSyncService,
		@Optional() private readonly notices?: KycDecisionNoticeService
	) {}

	async run(): Promise<HypervergeKycAutoSyncRunResult> {
		const rows = await this.claimRows()
		const result: HypervergeKycAutoSyncRunResult = {
			claimed: rows.length,
			applied: 0,
			waiting: 0,
			failed: 0,
		}
		let pace = false
		let rateLimited = false

		for (const row of rows) {
			if (rateLimited) {
				await this.releaseClaim(row.id)
				continue
			}
			if (pace) await sleepMs(KYC_AUTO_SYNC_PACE_MS)
			pace = true
			try {
				const outcome = await this.sync.syncFromHyperverge(row.id, null, { system: true })
				if (outcome.result === "applied") {
					result.applied += 1
					await this.releaseClaim(row.id)
					continue
				}
				result.waiting += 1
				if (row.status === "needs_review" || outcome.status === "needs_review") {
					void this.notices
						?.notifyAfterCommit({
							txnId: row.id,
							userId: row.user_id,
							kind: "under_review",
							reasonCode: null,
							reference: row.hv_transaction_id,
						})
						.catch((error: unknown) => {
							this.log.warn(
								`KYC review notice failed for ${row.hv_transaction_id}: ${error instanceof Error ? error.message : String(error)}`
							)
						})
				}
				await this.scheduleNext(row)
			} catch (error) {
				if (isHypervergeRateLimit(error)) {
					rateLimited = true
					result.failed += 1
					await this.scheduleNext(row)
					this.log.warn(
						`KYC auto-sync paused after a HyperVerge rate limit on ${row.hv_transaction_id}`
					)
					continue
				}
				result.failed += 1
				await this.scheduleNext(row)
				this.log.warn(
					`KYC auto-sync failed for ${row.hv_transaction_id}: ${error instanceof Error ? error.message : String(error)}`
				)
			}
		}

		if (result.claimed > 0) {
			this.log.log(JSON.stringify({ event: "hyperverge_kyc_auto_sync", ...result }))
		}
		return result
	}

	private async claimRows(): Promise<ClaimedRow[]> {
		// Static claim. The limit is a code constant, not user input. SKIP LOCKED is the
		// cross-process lock: production has no Redis, and blue/green can run two backends.
		const result = await db.execute(sql`
			UPDATE hyperverge_transactions AS t
			SET auto_sync_claimed_at = (now() AT TIME ZONE 'UTC'),
			    updated_at = (now() AT TIME ZONE 'UTC')
			WHERE t.id IN (
			  SELECT id
			  FROM hyperverge_transactions
			  WHERE deleted_at IS NULL
			    AND decision_at IS NULL
			    AND status IN ('needs_review', 'started')
			    AND hv_transaction_id IS NOT NULL
			    AND created_at > (now() AT TIME ZONE 'UTC') - interval '14 days'
			    AND (auto_sync_next_at IS NULL OR auto_sync_next_at <= (now() AT TIME ZONE 'UTC'))
			    AND (
			      auto_sync_claimed_at IS NULL
			      OR auto_sync_claimed_at < (now() AT TIME ZONE 'UTC') - interval '3 minutes'
			    )
			  ORDER BY auto_sync_next_at NULLS FIRST, created_at
			  LIMIT ${KYC_AUTO_SYNC_BATCH}
			  FOR UPDATE SKIP LOCKED
			)
			RETURNING t.id, t.user_id, t.hv_transaction_id, t.status, t.created_at, t.auto_sync_attempts
		`)
		const rows = (result as unknown as { rows?: ClaimedRow[] }).rows
		return rows ?? []
	}

	private async scheduleNext(row: ClaimedRow): Promise<void> {
		const attempts = (row.auto_sync_attempts ?? 0) + 1
		const now = new Date()
		await db
			.update(hypervergeTransactions)
			.set({
				autoSyncAttempts: attempts,
				autoSyncNextAt: new Date(now.getTime() + kycAutoSyncBackoffMs(attempts)),
				autoSyncClaimedAt: null,
				updatedAt: now,
			})
			.where(eq(hypervergeTransactions.id, row.id))
	}

	private async releaseClaim(id: string): Promise<void> {
		await db
			.update(hypervergeTransactions)
			.set({ autoSyncClaimedAt: null, updatedAt: new Date() })
			.where(eq(hypervergeTransactions.id, id))
	}
}

function isHypervergeRateLimit(error: unknown): boolean {
	if (!error || typeof error !== "object") return false
	const code = "code" in error ? String(error.code) : ""
	return code === "TOO_MANY_REQUESTS" || code === "HYPERVERGE_RATE_LIMIT"
}
