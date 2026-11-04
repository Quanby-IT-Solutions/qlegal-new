import { describe, expect, it } from "vitest"

import {
	GetIntegrationEnpInputSchema,
	IntegrationQreditUsagePaymentSchema,
	ListIntegrationEnpsInputSchema,
	ListIntegrationEnpsResultSchema,
	ListIntegrationQreditUsageInputSchema,
} from "./external-api.schema.js"

describe("ListIntegrationEnpsInputSchema", () => {
	it("applies defaults for page and limit", () => {
		const result = ListIntegrationEnpsInputSchema.parse({})
		expect(result.page).toBe(0)
		expect(result.limit).toBe(20)
		expect(result.includeDeleted).toBe(false)
	})

	it("accepts filters", () => {
		const result = ListIntegrationEnpsInputSchema.parse({
			page: "1",
			limit: "50",
			search: "Juan",
			certificateStatus: "certified",
			scCommissionStatus: "active",
			subOrgId: "sub-1",
			city: "Manila",
		})
		expect(result.page).toBe(1)
		expect(result.limit).toBe(50)
		expect(result.certificateStatus).toBe("certified")
	})

	it("rejects limit above 100", () => {
		expect(() => ListIntegrationEnpsInputSchema.parse({ limit: 101 })).toThrow()
	})
})

describe("GetIntegrationEnpInputSchema", () => {
	it("requires id", () => {
		expect(GetIntegrationEnpInputSchema.parse({ id: "user-1" })).toEqual({ id: "user-1" })
		expect(() => GetIntegrationEnpInputSchema.parse({})).toThrow()
	})
})

describe("ListIntegrationEnpsResultSchema", () => {
	it("accepts empty page", () => {
		const result = ListIntegrationEnpsResultSchema.parse({
			items: [],
			total: 0,
			page: 0,
			limit: 20,
		})
		expect(result.items).toEqual([])
	})
})

describe("ListIntegrationQreditUsageInputSchema", () => {
	const period = { from: "2026-10-01T00:00:00+08:00", to: "2026-11-01T00:00:00+08:00" }

	it("excludes unfinished sessions unless includeUnfinished is exactly true", () => {
		expect(ListIntegrationQreditUsageInputSchema.parse(period).includeUnfinished).toBe(false)
		expect(
			ListIntegrationQreditUsageInputSchema.parse({ ...period, includeUnfinished: "false" })
				.includeUnfinished
		).toBe(false)
		expect(
			ListIntegrationQreditUsageInputSchema.parse({ ...period, includeUnfinished: "true" })
				.includeUnfinished
		).toBe(true)
	})

	it("rejects a period whose end is not after its start", () => {
		expect(() =>
			ListIntegrationQreditUsageInputSchema.parse({ from: period.to, to: period.from })
		).toThrow()
	})

	it("accepts a session status filter and rejects unknown statuses", () => {
		expect(
			ListIntegrationQreditUsageInputSchema.parse({ ...period, appointmentStatus: "cancelled" })
				.appointmentStatus
		).toBe("cancelled")
		expect(() =>
			ListIntegrationQreditUsageInputSchema.parse({ ...period, appointmentStatus: "nope" })
		).toThrow()
	})

	it("accepts the KYC service filter", () => {
		expect(ListIntegrationQreditUsageInputSchema.parse({ ...period, service: "KYC" }).service).toBe(
			"KYC"
		)
	})
})

describe("IntegrationQreditUsagePaymentSchema", () => {
	it("accepts a refunded session payment", () => {
		const payment = {
			status: "refunded",
			amountPhp: 1500,
			refundedPhp: 1500,
			refundedAt: "2026-10-07T00:00:00.000Z",
			refundReason: "Admin refund",
			openRefundRequestStatus: null,
		}
		expect(IntegrationQreditUsagePaymentSchema.parse(payment)).toEqual(payment)
	})

	it("rejects an unknown payment status", () => {
		expect(() =>
			IntegrationQreditUsagePaymentSchema.parse({
				status: "chargeback",
				amountPhp: 1500,
				refundedPhp: 0,
				refundedAt: null,
				refundReason: null,
				openRefundRequestStatus: null,
			})
		).toThrow()
	})
})
