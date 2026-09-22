import { describe, expect, it } from "vitest"

import {
	CreateSalesEventSchema,
	SalesEventPublicTokenSchema,
	SalesEventStatsSchema,
	SalesEventTimeBucketSchema,
	UpdateSalesEventSchema,
} from "./sales-events.schema.js"

describe("CreateSalesEventSchema", () => {
	it("rejects blank event names", () => {
		expect(CreateSalesEventSchema.safeParse({ name: "   " }).success).toBe(false)
	})

	it("rejects an end date before the start date", () => {
		expect(
			CreateSalesEventSchema.safeParse({
				name: "September Roadshow",
				startsAt: "2026-09-22T10:00:00.000Z",
				endsAt: "2026-09-22T09:59:00.000Z",
			}).success
		).toBe(false)
	})
})

describe("UpdateSalesEventSchema", () => {
	it("requires at least one update field", () => {
		expect(UpdateSalesEventSchema.safeParse({ id: "event-1" }).success).toBe(false)
	})
})

describe("SalesEventPublicTokenSchema", () => {
	it("enforces opaque token length bounds", () => {
		expect(SalesEventPublicTokenSchema.safeParse("short").success).toBe(false)
		expect(SalesEventPublicTokenSchema.safeParse("a".repeat(201)).success).toBe(false)
		expect(SalesEventPublicTokenSchema.safeParse("a".repeat(32)).success).toBe(true)
	})
})

describe("SalesEventStatsSchema", () => {
	it("accepts summary stats and time buckets", () => {
		const result = SalesEventStatsSchema.safeParse({
			eventId: "event-1",
			uniqueSignIns: 12,
			scanCount: 18,
			todaySignIns: 5,
			last24HourSignIns: 8,
			scanToUniqueRate: 66.67,
			buckets: [
				{
					label: "10:00",
					startedAt: "2026-09-22T10:00:00.000Z",
					uniqueSignIns: 3,
					scanCount: 4,
				},
			],
		})

		expect(result.success).toBe(true)
	})
})

describe("SalesEventTimeBucketSchema", () => {
	it("rejects negative bucket counts", () => {
		expect(
			SalesEventTimeBucketSchema.safeParse({
				label: "10:00",
				startedAt: "2026-09-22T10:00:00.000Z",
				uniqueSignIns: -1,
				scanCount: 0,
			}).success
		).toBe(false)
	})
})
