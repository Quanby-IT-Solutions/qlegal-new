import { describe, expect, it } from "vitest"

import { sessionStartBlockedByIncompleteEdst } from "./edst-session-start-gate"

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
