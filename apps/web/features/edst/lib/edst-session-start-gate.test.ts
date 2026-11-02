import { describe, expect, it } from "vitest"

import {
	sessionStartBlockedByIncompleteEdst,
	sessionStartBlockedByUnreviewedDetails,
} from "./edst-session-start-gate"

const unsaved = { transactionNo: null, paidAt: null, atcCode: "DST114" }
const saved = {
	transactionNo: "123",
	paidAt: "2026-10-29T01:00:00.000Z",
	atcCode: "DST114",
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
