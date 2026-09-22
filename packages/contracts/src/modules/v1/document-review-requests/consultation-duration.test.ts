import { describe, expect, it } from "vitest"

import {
	CONSULTATION_DURATION_OPTIONS_MINUTES,
	CONSULTATION_RATE_PHP_PER_STEP,
	consultationFeePhpForDuration,
	formatConsultationDurationLabel,
	isConsultationDurationMinutes,
} from "./consultation-duration.js"

describe("consultation duration pricing", () => {
	it("charges ₱50 per 30-minute step", () => {
		expect(CONSULTATION_RATE_PHP_PER_STEP).toBe(50)
		expect(consultationFeePhpForDuration(30)).toBe(50)
		expect(consultationFeePhpForDuration(60)).toBe(100)
		expect(consultationFeePhpForDuration(90)).toBe(150)
		expect(consultationFeePhpForDuration(180)).toBe(300)
	})

	it("exposes 30-minute options through 3 hours", () => {
		expect(CONSULTATION_DURATION_OPTIONS_MINUTES).toEqual([30, 60, 90, 120, 150, 180])
		expect(isConsultationDurationMinutes(45)).toBe(false)
		expect(isConsultationDurationMinutes(120)).toBe(true)
	})

	it("formats duration labels", () => {
		expect(formatConsultationDurationLabel(30)).toBe("30 minutes")
		expect(formatConsultationDurationLabel(60)).toBe("1 hour")
		expect(formatConsultationDurationLabel(90)).toBe("1 hour 30 minutes")
	})
})
