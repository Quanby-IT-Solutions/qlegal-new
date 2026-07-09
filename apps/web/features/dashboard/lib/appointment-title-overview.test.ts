import { describe, expect, it } from "vitest"

import { buildAppointmentTitleOverview } from "./appointment-title-overview"

describe("buildAppointmentTitleOverview", () => {
	it("groups dashboard document labels from appointment titles", () => {
		const result = buildAppointmentTitleOverview(
			[
				{ title: " Affidavit of Loss " },
				{ title: "affidavit of loss" },
				{ title: "Deed of Sale" },
				{ title: "Special Power of Attorney" },
				{ title: "" },
			],
			["#111111", "#222222", "#333333"]
		)

		expect(result.total).toBe(4)
		expect(result.data).toEqual([
			{ key: "affidavit of loss", label: "Affidavit of Loss", value: 2, color: "#111111" },
			{ key: "deed of sale", label: "Deed of Sale", value: 1, color: "#222222" },
			{
				key: "special power of attorney",
				label: "Special Power of Attorney",
				value: 1,
				color: "#333333",
			},
		])
	})
})
