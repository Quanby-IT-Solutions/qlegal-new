import { describe, expect, it } from "vitest"

import {
	newlyPaidAppointments,
	PAYMENT_NOTIFICATION_WINDOW_MS,
	paymentNotificationMessage,
	recentPaymentAppointments,
} from "./payment-notifications"

const NOW = new Date("2026-10-18T12:00:00Z").getTime()

function booking(overrides: Partial<Parameters<typeof paymentNotificationMessage>[0]> = {}) {
	return {
		id: "apt-1",
		title: "Affidavit Of Loss Test 1",
		status: "confirmed" as const,
		enpId: "enp-1",
		clientId: "client-1",
		clientName: "Bai Gon",
		bookingPaymentMethod: "online" as const,
		confirmedAt: new Date(NOW - 60_000).toISOString(),
		quoteTotalPhp: 86,
		...overrides,
	}
}

describe("paymentNotificationMessage", () => {
	it("says the client paid online, and only promises cash at the session for cash", () => {
		expect(paymentNotificationMessage(booking())).toBe(
			"Bai Gon paid ₱86 for Affidavit Of Loss Test 1 — session confirmed"
		)
		expect(paymentNotificationMessage(booking({ bookingPaymentMethod: "cash" }))).toBe(
			"Bai Gon confirmed Affidavit Of Loss Test 1 — paying ₱86 in cash at the session"
		)
	})
})

describe("recentPaymentAppointments", () => {
	it("keeps the notary's own paid bookings from the last week", () => {
		const items = [
			booking({ id: "recent" }),
			booking({
				id: "old",
				confirmedAt: new Date(NOW - PAYMENT_NOTIFICATION_WINDOW_MS - 1).toISOString(),
			}),
			booking({
				id: "unpaid",
				status: "quote_sent",
				bookingPaymentMethod: null,
				confirmedAt: null,
			}),
			booking({ id: "someone-elses", enpId: "enp-2" }),
			booking({ id: "own-booking", clientId: "enp-1" }),
		]
		expect(recentPaymentAppointments(items, "enp-1", NOW).map(a => a.id)).toEqual(["recent"])
	})
})

describe("newlyPaidAppointments", () => {
	it("reports a booking that moved from awaiting payment to confirmed", () => {
		const previous = new Map([
			["apt-1", "quote_sent" as const],
			["apt-2", "confirmed" as const],
		])
		const now = [booking({ id: "apt-1" }), booking({ id: "apt-2" }), booking({ id: "apt-3" })]
		expect(newlyPaidAppointments(now, previous, "enp-1").map(a => a.id)).toEqual(["apt-1"])
	})
})
