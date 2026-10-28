import { describe, expect, it } from "vitest"

import {
	CLIENT_REQUESTED_TIME_LABEL,
	clientRequestedScheduleSentence,
	formatClientRequestedTime,
} from "./client-requested-time"

describe("client requested time", () => {
	it("formats the preferred slot in Philippine time", () => {
		expect(formatClientRequestedTime("2026-10-22T01:00:00.000Z")).toBe("Thu, Oct 22 · 9:00 AM")
		expect(CLIENT_REQUESTED_TIME_LABEL).toBe("Client requested:")
	})

	it("builds the send-quote sentence from that time", () => {
		expect(clientRequestedScheduleSentence("2026-10-22T01:00:00.000Z")).toBe(
			"Client requested Thu, Oct 22 · 9:00 AM. Keep it or propose another time (Philippine time)."
		)
	})
})
