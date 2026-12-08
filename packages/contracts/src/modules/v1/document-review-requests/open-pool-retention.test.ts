import { describe, expect, it } from "vitest"

import {
	DOCUMENT_REVIEW_OPEN_POOL_COMPLETENESS_REMINDER_MS,
	DOCUMENT_REVIEW_OPEN_POOL_MAX_ENP_DECLINES,
	DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS,
	documentReviewOpenPoolExpiresAt,
	isOpenPoolClientSchedulePast,
	isOpenPoolUploadWithinRetention,
	openPoolCancelInsteadOfReleaseNotice,
	openPoolCancelInsteadOfReleaseReason,
} from "./document-review-requests.schema.js"
import * as contractsBarrel from "../../../index.js"

describe("document review open-pool retention", () => {
	it("re-exports cancel helpers from the @repo/contracts barrel (claim imports these)", () => {
		expect(typeof contractsBarrel.openPoolCancelInsteadOfReleaseReason).toBe("function")
		expect(typeof contractsBarrel.openPoolCancelInsteadOfReleaseNotice).toBe("function")
		expect(contractsBarrel.DOCUMENT_REVIEW_OPEN_POOL_MAX_ENP_DECLINES).toBe(5)
	})

	it("is 24 hours, with a 12-hour completeness reminder", () => {
		expect(DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS).toBe(24 * 60 * 60 * 1000)
		expect(DOCUMENT_REVIEW_OPEN_POOL_COMPLETENESS_REMINDER_MS).toBe(12 * 60 * 60 * 1000)
	})

	it("computes an absolute Available Documents deadline from upload time", () => {
		const from = new Date("2026-11-19T00:00:00.000Z")
		expect(documentReviewOpenPoolExpiresAt(from).toISOString()).toBe("2026-11-20T00:00:00.000Z")
	})

	it("treats uploads as available until the retention window closes", () => {
		const now = Date.parse("2026-11-19T12:00:00.000Z")
		expect(isOpenPoolUploadWithinRetention("2026-11-18T12:00:01.000Z", now)).toBe(true)
		expect(isOpenPoolUploadWithinRetention("2026-11-18T12:00:00.000Z", now)).toBe(false)
		expect(isOpenPoolUploadWithinRetention(null, now)).toBe(false)
	})

	it("treats a client schedule as past only when every listed time has elapsed", () => {
		const now = Date.parse("2026-12-05T12:00:00.000Z")
		expect(isOpenPoolClientSchedulePast({ proposedSlots: null }, now)).toBe(false)
		expect(
			isOpenPoolClientSchedulePast(
				{ proposedSlots: ["2026-12-05T13:00:00.000Z"], sessionSignerSlots: [] },
				now
			)
		).toBe(false)
		expect(
			isOpenPoolClientSchedulePast(
				{
					proposedSlots: ["2026-12-05T09:17:00.000Z"],
					sessionSignerSlots: [{ role: "enp", scheduledAt: "2026-12-05T10:15:00.000Z" }],
				},
				now
			)
		).toBe(true)
	})

	it("cancels recirculation after retention, past schedule, or too many declines", () => {
		const now = Date.parse("2026-12-05T12:00:00.000Z")
		expect(
			openPoolCancelInsteadOfReleaseReason({
				createdAt: "2026-12-04T11:00:00.000Z",
				enpDeclineCount: 1,
				nowMs: now,
			})
		).toBe("retention_expired")
		expect(
			openPoolCancelInsteadOfReleaseReason({
				createdAt: "2026-12-05T01:00:00.000Z",
				proposedSlots: ["2026-12-05T10:00:00.000Z"],
				enpDeclineCount: 1,
				nowMs: now,
			})
		).toBe("schedule_past")
		expect(
			openPoolCancelInsteadOfReleaseReason({
				createdAt: "2026-12-05T01:00:00.000Z",
				enpDeclineCount: DOCUMENT_REVIEW_OPEN_POOL_MAX_ENP_DECLINES,
				nowMs: now,
			})
		).toBe("too_many_declines")
		expect(
			openPoolCancelInsteadOfReleaseReason({
				createdAt: "2026-12-05T01:00:00.000Z",
				enpDeclineCount: DOCUMENT_REVIEW_OPEN_POOL_MAX_ENP_DECLINES - 1,
				nowMs: now,
			})
		).toBeNull()
		expect(openPoolCancelInsteadOfReleaseNotice("schedule_past")).toMatch(/meeting time has passed/i)
	})
})
