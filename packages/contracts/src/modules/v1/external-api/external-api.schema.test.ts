import { describe, expect, it } from "vitest"

import {
	GetIntegrationEnpInputSchema,
	ListIntegrationEnpsInputSchema,
	ListIntegrationEnpsResultSchema,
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
