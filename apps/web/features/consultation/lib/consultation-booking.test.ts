import { describe, expect, it } from "vitest"

import { consultationAuthHref, consultationBookingHref } from "./consultation-booking"

const target = {
	enpId: "enp-1",
	enpDisplayName: "Atty. Ana Cruz",
	scheduledAtIso: "2026-10-12T02:00:00.000Z",
}

describe("consultation booking handoff", () => {
	it("preserves the selected ENP and notarization schedule through login and signup", () => {
		const bookingHref = consultationBookingHref({ ...target, purpose: "notarization" })
		for (const kind of ["login", "register"] as const) {
			const authUrl = new URL(consultationAuthHref(kind, bookingHref), "https://qlegal.test")
			const bookingUrl = new URL(authUrl.searchParams.get("redirect")!, authUrl.origin)
			expect(bookingUrl.pathname).toBe("/book-appointments")
			expect(Object.fromEntries(bookingUrl.searchParams)).toEqual({
				enpId: target.enpId,
				enpName: target.enpDisplayName,
				scheduledAt: target.scheduledAtIso,
				upload: "1",
				purpose: "notarization",
			})
			expect(bookingUrl.searchParams.has("mode")).toBe(false)
		}
	})

	it("keeps consultation as the default and carries its duration and remote mode", () => {
		const url = new URL(
			consultationBookingHref({ ...target, durationMinutes: 60 }),
			"https://qlegal.test"
		)
		expect(url.searchParams.get("purpose")).toBe("consultation")
		expect(url.searchParams.get("durationMinutes")).toBe("60")
		expect(url.searchParams.get("mode")).toBe("remote")
	})
})
