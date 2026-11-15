import { compareHistoryNewestFirst } from "./history-order"

const at = "2026-11-14T05:30:02.000Z"

function entry(id: string, kind: "signing" | "access", action: string, when = at) {
	return { id, kind, action, at: when }
}

describe("compareHistoryNewestFirst", () => {
	it("keeps newest first by time", () => {
		const older = entry("signing:a", "signing", "completed", "2026-11-14T05:00:00.000Z")
		const newer = entry("signing:b", "signing", "field_signed")
		expect([older, newer].sort(compareHistoryNewestFirst)).toEqual([newer, older])
	})

	it("shows Completed signing above Accepted consent when they share a timestamp", () => {
		const consent = entry("signing:z", "signing", "assent_accepted")
		const completed = entry("signing:a", "signing", "completed")
		expect([consent, completed].sort(compareHistoryNewestFirst)).toEqual([completed, consent])
		expect([completed, consent].sort(compareHistoryNewestFirst)).toEqual([completed, consent])
	})

	it("orders the seal after notarization and completion at the same instant", () => {
		const rows = [
			entry("signing:1", "signing", "completed"),
			entry("signing:2", "signing", "sealed"),
			entry("signing:3", "signing", "notarized"),
		]
		expect(rows.sort(compareHistoryNewestFirst).map(row => row.action)).toEqual([
			"sealed",
			"notarized",
			"completed",
		])
	})

	it("falls back to id so equal events have a stable order", () => {
		const a = entry("access:a", "access", "viewed")
		const b = entry("access:b", "access", "viewed")
		expect([a, b].sort(compareHistoryNewestFirst)).toEqual([b, a])
		expect([b, a].sort(compareHistoryNewestFirst)).toEqual([b, a])
	})
})
