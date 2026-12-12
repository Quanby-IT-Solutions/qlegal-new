import { describe, expect, it } from "vitest"

import { TLPE_UNPAID_LIST_POLL_MS } from "@/core/lib/tlpe-payment-poll"

import {
	APPOINTMENT_START_WINDOW_POLL_MS,
	appointmentDetailRefetchInterval,
	appointmentListNeedsStartWindowPoll,
	appointmentNeedsPaymentPoll,
	appointmentNeedsStartWindowPoll,
	appointmentStartWindowRefetchInterval,
} from "./appointment-start-window-poll"

describe("appointmentNeedsStartWindowPoll", () => {
	it("polls a confirmed appointment that is not yet startable", () => {
		expect(appointmentNeedsStartWindowPoll({ status: "confirmed", canStart: false })).toBe(true)
	})

	it("does not poll once the start window is open or the session has moved on", () => {
		expect(appointmentNeedsStartWindowPoll({ status: "confirmed", canStart: true })).toBe(false)
		expect(appointmentNeedsStartWindowPoll({ status: "in_session", canStart: false })).toBe(false)
		expect(appointmentNeedsStartWindowPoll(undefined)).toBe(false)
	})
})

describe("appointmentListNeedsStartWindowPoll", () => {
	it("polls the list when any confirmed row is still waiting for the start window", () => {
		expect(
			appointmentListNeedsStartWindowPoll([
				{ status: "confirmed", canStart: true },
				{ status: "confirmed", canStart: false },
			])
		).toBe(true)
		expect(
			appointmentListNeedsStartWindowPoll([{ status: "confirmed", canStart: true }])
		).toBe(false)
		expect(appointmentListNeedsStartWindowPoll([])).toBe(false)
	})
})

describe("appointmentStartWindowRefetchInterval", () => {
	it("keeps polling while waiting for canStart even if the realtime socket is up", () => {
		expect(appointmentStartWindowRefetchInterval(true, true)).toBe(APPOINTMENT_START_WINDOW_POLL_MS)
	})

	it("stops polling a ready query when the socket is connected", () => {
		expect(appointmentStartWindowRefetchInterval(false, true)).toBe(false)
	})

	it("falls back to polling when the socket is down", () => {
		expect(appointmentStartWindowRefetchInterval(false, false)).toBe(
			APPOINTMENT_START_WINDOW_POLL_MS
		)
	})
})

describe("appointmentNeedsPaymentPoll", () => {
	it("polls only while the quote is waiting for payment", () => {
		expect(appointmentNeedsPaymentPoll({ status: "quote_sent" })).toBe(true)
		expect(appointmentNeedsPaymentPoll({ status: "confirmed" })).toBe(false)
		expect(appointmentNeedsPaymentPoll(undefined)).toBe(false)
	})
})

describe("appointmentDetailRefetchInterval", () => {
	it("polls a quote_sent appointment even when the realtime socket is connected", () => {
		expect(appointmentDetailRefetchInterval({ status: "quote_sent", canStart: false }, true)).toBe(
			TLPE_UNPAID_LIST_POLL_MS
		)
	})

	it("keeps the start-window poll after payment, and stops once startable on a live socket", () => {
		expect(
			appointmentDetailRefetchInterval({ status: "confirmed", canStart: false }, true)
		).toBe(APPOINTMENT_START_WINDOW_POLL_MS)
		expect(appointmentDetailRefetchInterval({ status: "confirmed", canStart: true }, true)).toBe(
			false
		)
	})
})
