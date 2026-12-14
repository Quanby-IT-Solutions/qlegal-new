import { describe, expect, it } from "@jest/globals"

import {
	isKycAutoSyncDue,
	kycAutoSyncBackoffMs,
	kycAutoSyncClaimSql,
	kycAutoSyncGaveUp,
	planKycDecisionApply,
} from "./kyc-auto-sync"

const now = new Date("2026-12-14T00:00:00.000Z")

function dueRow(overrides: Record<string, unknown> = {}) {
	return {
		status: "needs_review" as const,
		deletedAt: null,
		decisionAt: null,
		hvTransactionId: "hv-1",
		createdAt: new Date("2026-12-13T00:00:00.000Z"),
		autoSyncNextAt: null,
		autoSyncClaimedAt: null,
		...overrides,
	}
}

describe("kyc auto-sync claim", () => {
	it("backs off 2 minutes, 10 minutes, 1 hour, then daily", () => {
		expect(kycAutoSyncBackoffMs(1)).toBe(2 * 60_000)
		expect(kycAutoSyncBackoffMs(2)).toBe(10 * 60_000)
		expect(kycAutoSyncBackoffMs(3)).toBe(60 * 60_000)
		expect(kycAutoSyncBackoffMs(4)).toBe(24 * 60 * 60_000)
		expect(kycAutoSyncBackoffMs(30)).toBe(24 * 60 * 60_000)
	})

	it("gives up after 14 days", () => {
		expect(kycAutoSyncGaveUp(new Date("2026-11-30T00:00:00.000Z"), now)).toBe(false)
		expect(kycAutoSyncGaveUp(new Date("2026-11-29T23:00:00.000Z"), now)).toBe(true)
	})

	it("claims only undecided needs_review and started rows whose lease is free", () => {
		expect(isKycAutoSyncDue(dueRow(), now)).toBe(true)
		expect(isKycAutoSyncDue(dueRow({ status: "started" }), now)).toBe(true)
		expect(isKycAutoSyncDue(dueRow({ status: "success" }), now)).toBe(false)
		expect(isKycAutoSyncDue(dueRow({ decisionAt: now }), now)).toBe(false)
		expect(isKycAutoSyncDue(dueRow({ hvTransactionId: "  " }), now)).toBe(false)
		expect(isKycAutoSyncDue(dueRow({ createdAt: new Date("2026-11-01T00:00:00.000Z") }), now)).toBe(
			false
		)
		expect(
			isKycAutoSyncDue(dueRow({ autoSyncNextAt: new Date("2026-12-14T00:10:00.000Z") }), now)
		).toBe(false)
		expect(
			isKycAutoSyncDue(dueRow({ autoSyncClaimedAt: new Date("2026-12-13T23:59:00.000Z") }), now)
		).toBe(false)
		expect(
			isKycAutoSyncDue(dueRow({ autoSyncClaimedAt: new Date("2026-12-13T23:50:00.000Z") }), now)
		).toBe(true)
	})

	it("locks the claim with skip locked and ignores decided rows", () => {
		const sql = kycAutoSyncClaimSql()
		expect(sql).toContain("FOR UPDATE SKIP LOCKED")
		expect(sql).toContain("decision_at IS NULL")
		expect(sql).toContain("status IN ('needs_review', 'started')")
		expect(sql).toContain("interval '14 days'")
		expect(sql).not.toContain("DROP")
	})
})

describe("planKycDecisionApply", () => {
	it("is idempotent when the same terminal decision is already stored", () => {
		expect(
			planKycDecisionApply({
				txnStatus: "fail",
				decisionAt: now,
				incomingDbStatus: "fail",
				newerAttemptId: null,
			})
		).toBe("skip")
		expect(
			planKycDecisionApply({
				txnStatus: "success",
				decisionAt: now,
				incomingDbStatus: "success",
				newerAttemptId: null,
			})
		).toBe("skip")
	})

	it("applies a correction and does not let a late webhook overwrite a newer attempt", () => {
		expect(
			planKycDecisionApply({
				txnStatus: "fail",
				decisionAt: now,
				incomingDbStatus: "success",
				newerAttemptId: null,
			})
		).toBe("apply")
		expect(
			planKycDecisionApply({
				txnStatus: "needs_review",
				decisionAt: null,
				incomingDbStatus: "fail",
				newerAttemptId: "txn-newer",
			})
		).toBe("record_only")
		expect(
			planKycDecisionApply({
				txnStatus: "needs_review",
				decisionAt: null,
				incomingDbStatus: "fail",
				newerAttemptId: null,
			})
		).toBe("apply")
	})
})
