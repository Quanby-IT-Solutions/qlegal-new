import { describe, expect, it } from "vitest"

import {
	PAYMENT_NOTIFICATION_WINDOW_MS,
	paymentNotificationText,
	recentPaymentAppointments,
} from "./payment-notifications"

const NOW = new Date("2026-10-18T12:00:00Z").getTime()

function booking(overrides: Partial<Parameters<typeof paymentNotificationText>[0]> = {}) {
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

describe("paymentNotificationText", () => {
	it("says money arrived only for online payment", () => {
		expect(paymentNotificationText(booking())).toEqual({
			title: "Payment received",
			body: "Bai Gon · Affidavit Of Loss Test 1 · ₱86",
		})
		expect(paymentNotificationText(booking({ bookingPaymentMethod: "cash" })).title).toBe(
			"Booking confirmed · cash at session"
		)
		expect(paymentNotificationText(booking({ bookingPaymentMethod: null })).title).toBe(
			"Booking confirmed"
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
			booking({
				id: "no-method",
				bookingPaymentMethod: null,
				confirmedAt: new Date(NOW - 120_000).toISOString(),
			}),
			booking({ id: "someone-elses", enpId: "enp-2" }),
			booking({ id: "own-booking", clientId: "enp-1" }),
		]
		expect(recentPaymentAppointments(items, "enp-1", NOW).map(a => a.id)).toEqual([
			"recent",
			"no-method",
		])
	})
})
