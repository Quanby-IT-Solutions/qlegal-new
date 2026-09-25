import { describe, expect, it } from "vitest"

import {
	clampConsultationDurationMinutes,
	formatConsultationDurationLabel,
	stepConsultationDurationMinutes,
} from "./consultation-duration"

describe("consultation duration stepper", () => {
	it("clamps to 30–180 in 30-minute steps", () => {
		expect(clampConsultationDurationMinutes(null)).toBe(30)
		expect(clampConsultationDurationMinutes(15)).toBe(30)
		expect(clampConsultationDurationMinutes(45)).toBe(60)
		expect(clampConsultationDurationMinutes(200)).toBe(180)
	})

	it("steps by ±30 within bounds", () => {
		expect(stepConsultationDurationMinutes(30, 1)).toBe(60)
		expect(stepConsultationDurationMinutes(30, -1)).toBe(30)
		expect(stepConsultationDurationMinutes(180, 1)).toBe(180)
		expect(stepConsultationDurationMinutes(180, -1)).toBe(150)
	})

	it("formats human-readable labels", () => {
		expect(formatConsultationDurationLabel(30)).toBe("30 minutes")
		expect(formatConsultationDurationLabel(60)).toBe("1 hour")
		expect(formatConsultationDurationLabel(90)).toBe("1 hour 30 minutes")
		expect(formatConsultationDurationLabel(120)).toBe("2 hours")
	})
})
