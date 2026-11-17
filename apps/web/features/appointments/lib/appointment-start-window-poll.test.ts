import { describe, expect, it } from "vitest"

import {
	APPOINTMENT_START_WINDOW_POLL_MS,
	appointmentListNeedsStartWindowPoll,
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
