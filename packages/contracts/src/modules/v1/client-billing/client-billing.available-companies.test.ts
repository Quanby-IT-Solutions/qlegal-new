import { describe, expect, it } from "vitest"

import { ListAvailableBillingCompaniesResultSchema } from "./client-billing.schema.js"

describe("ListAvailableBillingCompaniesResultSchema", () => {
	it("requires canInlineGrant so firm ENPs hide the solo grant form", () => {
		const parsed = ListAvailableBillingCompaniesResultSchema.parse({
			items: [],
			canInlineGrant: false,
		})
		expect(parsed.canInlineGrant).toBe(false)
		expect(() =>
			ListAvailableBillingCompaniesResultSchema.parse({
				items: [],
			})
		).toThrow()
	})
})
