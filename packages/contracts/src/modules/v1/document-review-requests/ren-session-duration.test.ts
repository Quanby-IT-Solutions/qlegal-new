import { describe, expect, it } from "vitest"

import {
	DEFAULT_REN_SESSION_DURATION_MINUTES,
	formatRenSessionDurationLabel,
	isRenSessionDurationMinutes,
	recommendedRenSessionDurationMinutes,
	REN_SESSION_DURATION_ADVISORY,
	REN_SESSION_DURATION_ADVISORY_EXTENSION,
	REN_SESSION_DURATION_OPTIONS_MINUTES,
	REN_SESSION_LONGER_DURATION_DOC_THRESHOLD,
} from "./ren-session-duration.js"

describe("ren-session-duration", () => {
	it("exposes 30 / 60 / 120 minute options with a 30-minute default", () => {
		expect(REN_SESSION_DURATION_OPTIONS_MINUTES).toEqual([30, 60, 120])
		expect(DEFAULT_REN_SESSION_DURATION_MINUTES).toBe(30)
		expect(isRenSessionDurationMinutes(30)).toBe(true)
		expect(isRenSessionDurationMinutes(90)).toBe(false)
	})

	it("recommends 30 minutes for 1–2 documents and 60 for 3+", () => {
		expect(REN_SESSION_LONGER_DURATION_DOC_THRESHOLD).toBe(3)
		expect(recommendedRenSessionDurationMinutes(0)).toBe(30)
		expect(recommendedRenSessionDurationMinutes(1)).toBe(30)
		expect(recommendedRenSessionDurationMinutes(2)).toBe(30)
		expect(recommendedRenSessionDurationMinutes(3)).toBe(60)
		expect(recommendedRenSessionDurationMinutes(5)).toBe(60)
	})

	it("labels durations for the selection buttons", () => {
		expect(formatRenSessionDurationLabel(30)).toBe("30 Minutes")
		expect(formatRenSessionDurationLabel(60)).toBe("1 Hour")
		expect(formatRenSessionDurationLabel(120)).toBe("2 Hours")
	})

	it("keeps the client-facing advisory copy stable", () => {
		expect(REN_SESSION_DURATION_ADVISORY).toBe(
			"For 1–2 documents, we recommend booking a 30-minute session. For 3 or more documents, please select a 1-hour or 2-hour session, depending on the number and complexity of your documents. Each 30 mins session consumes 1 Qredit."
		)
		expect(REN_SESSION_DURATION_ADVISORY_EXTENSION).toBe(
			"If additional time is needed, you may click extend session that may incur additional fees."
		)
	})
})
