import { describe, expect, it } from "vitest"

import {
	identityAuditQueueForStatus,
	parseIdentityAuditStatus,
	sortIdentityAuditsNewestFirst,
} from "./identity-audit-filters"

describe("parseIdentityAuditStatus", () => {
	it("reads the in-progress filter used by the overview card", () => {
		expect(parseIdentityAuditStatus("in_progress")).toBe("in_progress")
	})

	it("ignores unknown status values", () => {
		expect(parseIdentityAuditStatus("nope")).toBe("all")
		expect(parseIdentityAuditStatus(null)).toBe("all")
	})
})

describe("identityAuditQueueForStatus", () => {
	it("keeps in-progress on the awaiting-review queue", () => {
		expect(identityAuditQueueForStatus("in_progress")).toBe("waiting")
	})

	it("opens the full list for decided statuses", () => {
		expect(identityAuditQueueForStatus("approved")).toBe("all")
		expect(identityAuditQueueForStatus("manually_declined")).toBe("all")
	})
})

describe("sortIdentityAuditsNewestFirst", () => {
	it("orders by submittedAt descending without mutating the input", () => {
		const rows = [
			{ id: "old", submittedAt: "2026-12-01T00:00:00.000Z" },
			{ id: "new", submittedAt: "2026-12-13T00:00:00.000Z" },
		]
		expect(sortIdentityAuditsNewestFirst(rows).map(row => row.id)).toEqual(["new", "old"])
		expect(rows.map(row => row.id)).toEqual(["old", "new"])
	})
})
