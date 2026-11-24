import { describe, expect, it } from "vitest"

import {
	CreateStaffOfwConsultationInputSchema,
	STAFF_OFW_BOOKING_SOURCE,
	staffOfwConsultationEnpQredits,
} from "./staff-consultations.schema.js"

describe("staff OFW consultation schema", () => {
	it("estimates 2.5 ENP Qredits for the fixed 30-min overseas promo", () => {
		expect(staffOfwConsultationEnpQredits(30)).toBe(2.5)
		expect(STAFF_OFW_BOOKING_SOURCE).toBe("sales_ofw_international")
	})

	it("accepts a create payload with ISO schedule", () => {
		const parsed = CreateStaffOfwConsultationInputSchema.parse({
			clientUserId: "client-1",
			enpUserId: "enp-1",
			scheduledAt: "2026-12-01T02:00:00.000Z",
		})
		expect(parsed.enpUserId).toBe("enp-1")
	})
})
