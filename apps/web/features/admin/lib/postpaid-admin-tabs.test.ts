import { describe, expect, it } from "vitest"

import {
	OPERATIONS_ADMIN_POSTPAID_TABS,
	parsePostpaidAdminTab,
	postpaidListPageRange,
} from "./postpaid-admin-tabs"

describe("parsePostpaidAdminTab", () => {
	it("keeps known tabs", () => {
		expect(parsePostpaidAdminTab("waive")).toBe("waive")
		expect(parsePostpaidAdminTab("reload")).toBe("reload")
		expect(parsePostpaidAdminTab("statements")).toBe("statements")
	})

	it("falls back to waive for tabs Operations Admin can't see (T-008)", () => {
		expect(parsePostpaidAdminTab("reload", OPERATIONS_ADMIN_POSTPAID_TABS)).toBe("waive")
		expect(parsePostpaidAdminTab("statements", OPERATIONS_ADMIN_POSTPAID_TABS)).toBe("statements")
	})

	it("falls back to waive for missing or unknown values", () => {
		expect(parsePostpaidAdminTab(undefined)).toBe("waive")
		expect(parsePostpaidAdminTab(null)).toBe("waive")
		expect(parsePostpaidAdminTab("")).toBe("waive")
		expect(parsePostpaidAdminTab("Statements")).toBe("waive")
		expect(parsePostpaidAdminTab("drawer")).toBe("waive")
	})

	it("uses the first value of a repeated param", () => {
		expect(parsePostpaidAdminTab(["reload", "statements"])).toBe("reload")
	})
})

describe("postpaidListPageRange", () => {
	it("labels the first page", () => {
		expect(postpaidListPageRange(0, 73)).toMatchObject({
			from: 1,
			to: 25,
			pageCount: 3,
			hasPrev: false,
			hasNext: true,
			label: "Showing 1–25 of 73",
		})
	})

	it("labels a partial last page", () => {
		expect(postpaidListPageRange(2, 73)).toMatchObject({
			from: 51,
			to: 73,
			hasPrev: true,
			hasNext: false,
			label: "Showing 51–73 of 73",
		})
	})

	it("handles empty lists", () => {
		expect(postpaidListPageRange(0, 0)).toMatchObject({
			from: 0,
			to: 0,
			pageCount: 1,
			hasNext: false,
			label: "Showing 0–0 of 0",
		})
	})

	it("clamps a page past the end", () => {
		expect(postpaidListPageRange(9, 30).label).toBe("Showing 26–30 of 30")
	})
})
