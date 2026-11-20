import { describe, expect, it } from "vitest"

import {
	DOCUMENT_REVIEW_OPEN_POOL_COMPLETENESS_REMINDER_MS,
	DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS,
	documentReviewOpenPoolExpiresAt,
	isOpenPoolUploadWithinRetention,
} from "./document-review-requests.schema.js"

describe("document review open-pool retention", () => {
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
})
