import { describe, expect, it } from "vitest"

import {
	AdminDailyDocumentAppointmentAnalyticsInputSchema,
	AdminDailyDocumentAppointmentAnalyticsSchema,
} from "./admin.schema.js"

describe("AdminDailyDocumentAppointmentAnalytics schemas", () => {
	it("accepts a date range input", () => {
		const parsed = AdminDailyDocumentAppointmentAnalyticsInputSchema.parse({
			from: "2026-11-01",
			to: "2026-11-18",
		})
		expect(parsed).toEqual({ from: "2026-11-01", to: "2026-11-18" })
	})

	it("accepts totals, live available, and daily trend points", () => {
		const parsed = AdminDailyDocumentAppointmentAnalyticsSchema.parse({
			currentlyAvailable: 4,
			totals: {
				availableDocuments: 10,
				newDocuments: 12,
				notarizedDocuments: 7,
				cancelledAppointments: 2,
				declinedRequests: 1,
			},
			trend: [
				{
					date: "2026-11-18",
					availableDocuments: 3,
					newDocuments: 4,
					notarizedDocuments: 2,
					cancelledAppointments: 1,
					declinedRequests: 0,
				},
			],
		})
		expect(parsed.currentlyAvailable).toBe(4)
		expect(parsed.trend).toHaveLength(1)
	})
})
