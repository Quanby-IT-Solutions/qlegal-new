import { describe, expect, it } from "vitest"

import {
	sessionStartBlockedByEdstQueryState,
	sessionStartBlockedByIncompleteEdst,
	sessionStartBlockedByUnreviewedDetails,
	sessionStartBlockedByUnreviewedDetailsQueryState,
	sessionStartEdstBlockAppliesToViewer,
} from "./edst-session-start-gate"

const unsaved = { transactionNo: null, paidAt: null, atcCode: "DST114" }
// d8ab28b2e: a receipt is saved only once every stamp also has its amount (and ATC).
const saved = {
	transactionNo: "123",
	paidAt: "2026-10-29T01:00:00.000Z",
	atcCode: "DST114",
	edstCount: 1,
	amountPhp: 45,
}

describe("sessionStartBlockedByIncompleteEdst", () => {
	it("does not block when no eDST was added", () => {
		expect(sessionStartBlockedByIncompleteEdst(undefined)).toBe(false)
		expect(sessionStartBlockedByIncompleteEdst([])).toBe(false)
	})

	it("blocks while a stamped document still needs a saved receipt", () => {
		expect(sessionStartBlockedByIncompleteEdst([unsaved])).toBe(true)
		expect(sessionStartBlockedByIncompleteEdst([saved, unsaved])).toBe(true)
	})

	it("allows start once every stamped document is saved", () => {
		expect(sessionStartBlockedByIncompleteEdst([saved])).toBe(false)
	})

	it("blocks while a stamp has no amount, even with a transaction number and ATC", () => {
		expect(sessionStartBlockedByIncompleteEdst([{ ...saved, amountPhp: 0 }])).toBe(true)
		// Shared BIR model: only the total amount matters, not each expanded row.
		expect(
			sessionStartBlockedByIncompleteEdst([
				{
					...saved,
					edstCount: 2,
					amountPhp: 0,
					stamps: [
						{ amountPhp: 0, atcCode: "DST114" },
						{ amountPhp: 0, atcCode: "DST114" },
					],
				},
			])
		).toBe(true)
	})
})

describe("sessionStartEdstBlockAppliesToViewer", () => {
	it("shows the eDST start block only to the assigned ENP", () => {
		expect(
			sessionStartEdstBlockAppliesToViewer({
				viewerIsAssignedEnp: true,
				blockedByIncompleteEdst: true,
			})
		).toBe(true)
	})

	it("never disables Start/Join for a client because eDST details are missing", () => {
		expect(
			sessionStartEdstBlockAppliesToViewer({
				viewerIsAssignedEnp: false,
				blockedByIncompleteEdst: true,
			})
		).toBe(false)
		expect(
			sessionStartEdstBlockAppliesToViewer({
				viewerIsAssignedEnp: false,
				blockedByIncompleteEdst: false,
			})
		).toBe(false)
	})

	it("does not block the ENP once receipts are complete", () => {
		expect(
			sessionStartEdstBlockAppliesToViewer({
				viewerIsAssignedEnp: true,
				blockedByIncompleteEdst: false,
			})
		).toBe(false)
	})
})

describe("sessionStartBlockedByUnreviewedDetails", () => {
	const reviewedAt = "2026-11-02T01:00:00.000Z"

	it("does not block when no eDST was added — stamps are attached in-session", () => {
		expect(sessionStartBlockedByUnreviewedDetails(undefined, null)).toBe(false)
		expect(sessionStartBlockedByUnreviewedDetails([], null)).toBe(false)
	})

	it("blocks while View Details was never saved", () => {
		expect(sessionStartBlockedByUnreviewedDetails([saved], null)).toBe(true)
		expect(sessionStartBlockedByUnreviewedDetails([saved], undefined)).toBe(true)
	})

	it("blocks while a receipt is still unsaved even after a review", () => {
		expect(sessionStartBlockedByUnreviewedDetails([saved, unsaved], reviewedAt)).toBe(true)
	})

	it("allows start once View Details is saved and every receipt is complete", () => {
		expect(sessionStartBlockedByUnreviewedDetails([saved], reviewedAt)).toBe(false)
	})
})

describe("sessionStartBlockedByEdstQueryState", () => {
	it("fails closed while eDST documents have not loaded yet", () => {
		expect(
			sessionStartBlockedByEdstQueryState({
				enabled: true,
				hasData: false,
				documents: undefined,
			})
		).toBe(true)
	})

	it("does not block when the gate is disabled", () => {
		expect(
			sessionStartBlockedByEdstQueryState({
				enabled: false,
				hasData: false,
				documents: undefined,
			})
		).toBe(false)
	})

	it("uses the incomplete-receipt rule once data is present", () => {
		expect(
			sessionStartBlockedByEdstQueryState({
				enabled: true,
				hasData: true,
				documents: [unsaved],
			})
		).toBe(true)
		expect(
			sessionStartBlockedByEdstQueryState({
				enabled: true,
				hasData: true,
				documents: [saved],
			})
		).toBe(false)
		expect(
			sessionStartBlockedByEdstQueryState({
				enabled: true,
				hasData: true,
				documents: [],
			})
		).toBe(false)
	})
})

describe("sessionStartBlockedByUnreviewedDetailsQueryState", () => {
	const reviewedAt = "2026-11-02T01:00:00.000Z"

	it("fails closed while eDST documents have not loaded yet", () => {
		expect(
			sessionStartBlockedByUnreviewedDetailsQueryState({
				enabled: true,
				hasData: false,
				documents: undefined,
				detailsReviewedAt: reviewedAt,
			})
		).toBe(true)
	})

	it("uses the unreviewed-details rule once data is present", () => {
		expect(
			sessionStartBlockedByUnreviewedDetailsQueryState({
				enabled: true,
				hasData: true,
				documents: [saved],
				detailsReviewedAt: null,
			})
		).toBe(true)
		expect(
			sessionStartBlockedByUnreviewedDetailsQueryState({
				enabled: true,
				hasData: true,
				documents: [saved],
				detailsReviewedAt: reviewedAt,
			})
		).toBe(false)
	})
})
