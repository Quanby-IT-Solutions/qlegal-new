import { describe, expect, it } from "vitest"

import { mapDocumentTypeOverviewChartData } from "./document-type-overview"

describe("mapDocumentTypeOverviewChartData", () => {
	it("assigns chart colors to API overview items", () => {
		const result = mapDocumentTypeOverviewChartData(
			{
				total: 3,
				items: [
					{ key: "affidavit of loss", label: "Affidavit of Loss", value: 2 },
					{ key: "deed of sale", label: "Deed of Sale", value: 1 },
				],
			},
			["#111111", "#222222"]
		)

		expect(result.total).toBe(3)
		expect(result.data).toEqual([
			{ key: "affidavit of loss", label: "Affidavit of Loss", value: 2, color: "#111111" },
			{ key: "deed of sale", label: "Deed of Sale", value: 1, color: "#222222" },
		])
	})
})
