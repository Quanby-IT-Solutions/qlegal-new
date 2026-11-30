import { describe, expect, it } from "vitest"

import {
	enterpriseChipOptions,
	groupByEnterprise,
	orderByEnterprise,
	UNNAMED_ENTERPRISE,
} from "./enterprise-pool-groups"

const rows = [
	{ id: "1", enterpriseName: "Cruz & Associates" },
	{ id: "2", enterpriseName: "Northwind Holdings" },
	{ id: "3", enterpriseName: "Cruz & Associates" },
	{ id: "4", enterpriseName: null },
]

describe("enterprise pool groups", () => {
	it("puts the viewer's enterprise first, then A–Z", () => {
		expect(enterpriseChipOptions(rows, "Northwind Holdings")).toEqual([
			"Northwind Holdings",
			"Cruz & Associates",
			UNNAMED_ENTERPRISE,
		])
	})

	it("keeps groups contiguous and the existing order inside a group", () => {
		const ordered = orderByEnterprise(rows, "Northwind Holdings")
		expect(ordered.map(row => row.id)).toEqual(["2", "1", "3", "4"])
		expect(groupByEnterprise(ordered).map(group => [group.name, group.items.length])).toEqual([
			["Northwind Holdings", 1],
			["Cruz & Associates", 2],
			[UNNAMED_ENTERPRISE, 1],
		])
	})
})
