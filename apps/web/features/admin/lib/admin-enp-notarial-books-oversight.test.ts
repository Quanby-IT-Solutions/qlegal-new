import { describe, expect, it } from "vitest"

import type { AdminMonthlyBookSubmission } from "@repo/contracts"

import {
	buildEnbActiveFilterChips,
	buildEnbDeadlineCallout,
	clearEnbFilterChip,
	EMPTY_ENB_OVERSIGHT_FILTERS,
	enbOversightStatusLabel,
	enbSubmissionDueDate,
	filterEnbOversightRows,
	formatEnbMonthLabel,
	resolveEnbOversightStatus,
	resolveEnbScSync,
	sortEnbOversightRows,
	summarizeEnbOversightRows,
	type EnbOversightFilters,
} from "./admin-enp-notarial-books-oversight"

function row(
	partial: Partial<AdminMonthlyBookSubmission> &
		Pick<AdminMonthlyBookSubmission, "enpUserId" | "name">
): AdminMonthlyBookSubmission {
	return {
		email: null,
		commissionNumber: null,
		location: null,
		bookYearKey: "2026-11",
		bookLabel: "Book 11 — November 2026",
		entryCount: 0,
		actTypes: [],
		emailedAt: null,
		scpStatus: null,
		scpSubmittedAt: null,
		scpMessage: null,
		...partial,
	}
}

describe("resolveEnbOversightStatus", () => {
	it("labels zero-entry not-submitted books", () => {
		expect(resolveEnbOversightStatus(row({ enpUserId: "1", name: "A", entryCount: 0 }))).toBe(
			"not_submitted_zero"
		)
		expect(
			enbOversightStatusLabel(
				resolveEnbOversightStatus(row({ enpUserId: "1", name: "A", entryCount: 0 }))
			)
		).toBe("0 entries · Not submitted")
	})

	it("labels submitted zero-entry and sync-failed rows", () => {
		expect(
			resolveEnbOversightStatus(
				row({
					enpUserId: "1",
					name: "A",
					entryCount: 0,
					emailedAt: "2026-11-01T00:00:00.000Z",
					scpStatus: "submitted",
				})
			)
		).toBe("submitted_zero")
		expect(
			resolveEnbOversightStatus(
				row({
					enpUserId: "1",
					name: "A",
					entryCount: 4,
					scpStatus: "failed",
				})
			)
		).toBe("sync_failed")
	})
})

describe("summarize + filterEnbOversightRows", () => {
	const rows = [
		row({
			enpUserId: "1",
			name: "Atty. Maria Santos",
			commissionNumber: "ENP-2024-0112",
			location: "Quezon City, NCR",
			entryCount: 18,
			emailedAt: "2026-11-03T00:00:00.000Z",
			scpStatus: "submitted",
			actTypes: ["acknowledgment"],
		}),
		row({
			enpUserId: "2",
			name: "Atty. Jose Reyes",
			commissionNumber: "ENP-2023-0087",
			location: "Makati City, NCR",
			entryCount: 0,
		}),
		row({
			enpUserId: "3",
			name: "Atty. Ana Dela Cruz",
			location: "Cebu City, Cebu",
			entryCount: 9,
			emailedAt: "2026-11-02T00:00:00.000Z",
			scpStatus: "failed",
			actTypes: ["affidavit"],
		}),
		row({
			enpUserId: "4",
			name: "Atty. Ramon Bautista",
			location: "Davao City",
			entryCount: 0,
			emailedAt: "2026-11-01T00:00:00.000Z",
			scpStatus: "submitted",
		}),
	]

	it("keeps zero-entry ENPs in the full list and summary", () => {
		const summary = summarizeEnbOversightRows(rows)
		expect(summary.total).toBe(4)
		expect(summary.zeroEntries).toBe(2)
		expect(summary.notSubmitted).toBe(1)
		expect(summary.syncFailed).toBe(1)
		expect(summary.submitted).toBe(2)
	})

	it("filters by not-submitted card and search", () => {
		const filtered = filterEnbOversightRows(rows, {
			...EMPTY_ENB_OVERSIGHT_FILTERS,
			summaryCard: "not_submitted",
		})
		expect(filtered.map(r => r.enpUserId)).toEqual(["2"])

		const search = filterEnbOversightRows(rows, {
			...EMPTY_ENB_OVERSIGHT_FILTERS,
			search: "0087",
		})
		expect(search).toHaveLength(1)
		expect(search[0]?.name).toContain("Jose")
	})

	it("filters by act type and entries", () => {
		const byAct = filterEnbOversightRows(rows, {
			...EMPTY_ENB_OVERSIGHT_FILTERS,
			actType: "affidavit",
		})
		expect(byAct.map(r => r.enpUserId)).toEqual(["3"])

		const noEntries = filterEnbOversightRows(rows, {
			...EMPTY_ENB_OVERSIGHT_FILTERS,
			entries: "no_entries",
		})
		expect(noEntries).toHaveLength(2)
	})
})

describe("deadline + chips + sort", () => {
	it("computes Dec 10 deadline for a November book", () => {
		const due = enbSubmissionDueDate("2026-11")
		expect(due?.getFullYear()).toBe(2026)
		expect(due?.getMonth()).toBe(11)
		expect(due?.getDate()).toBe(10)
		expect(formatEnbMonthLabel("2026-11")).toBe("November 2026")

		const callout = buildEnbDeadlineCallout("2026-11", new Date("2026-12-04T04:00:00.000Z"))
		expect(callout?.headline).toContain("Dec 10, 2026")
		expect(callout?.headline).toContain("6 days left")
	})

	it("builds and clears active filter chips", () => {
		const filters: EnbOversightFilters = {
			...EMPTY_ENB_OVERSIGHT_FILTERS,
			status: "not_submitted",
			summaryCard: "not_submitted",
			search: "Reyes",
		}
		const chips = buildEnbActiveFilterChips(filters)
		expect(chips.map(c => c.id).sort()).toEqual(["search", "status", "summaryCard"])
		const cleared = clearEnbFilterChip(filters, "status")
		expect(cleared.status).toBe("all")
	})

	it("sorts by entries descending", () => {
		const rows = [
			row({ enpUserId: "a", name: "A", entryCount: 2 }),
			row({ enpUserId: "b", name: "B", entryCount: 9 }),
			row({ enpUserId: "c", name: "C", entryCount: 0 }),
		]
		const sorted = sortEnbOversightRows(rows, "entries", "desc")
		expect(sorted.map(r => r.enpUserId)).toEqual(["b", "a", "c"])
	})

	it("resolves SC sync labels", () => {
		expect(resolveEnbScSync(row({ enpUserId: "1", name: "A", scpStatus: "submitted" })).kind).toBe(
			"synced"
		)
		expect(resolveEnbScSync(row({ enpUserId: "1", name: "A", scpStatus: "failed" })).kind).toBe(
			"failed"
		)
		expect(resolveEnbScSync(row({ enpUserId: "1", name: "A" })).kind).toBe("none")
	})
})
