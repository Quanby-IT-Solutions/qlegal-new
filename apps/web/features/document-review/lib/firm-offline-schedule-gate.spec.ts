import {
	canSubmitDocumentUploadWithOfflineSchedule,
} from "./firm-offline-schedule-gate"

describe("canSubmitDocumentUploadWithOfflineSchedule", () => {
	it("allows submit when ENP is online without a slot", () => {
		expect(
			canSubmitDocumentUploadWithOfflineSchedule({
				baseValid: true,
				requiresOfflineSchedule: false,
				scheduledSlotIso: null,
			})
		).toBe(true)
	})

	it("blocks submit when offline and no slot selected", () => {
		expect(
			canSubmitDocumentUploadWithOfflineSchedule({
				baseValid: true,
				requiresOfflineSchedule: true,
				scheduledSlotIso: null,
			})
		).toBe(false)
	})

	it("allows submit when offline and a slot is selected", () => {
		expect(
			canSubmitDocumentUploadWithOfflineSchedule({
				baseValid: true,
				requiresOfflineSchedule: true,
				scheduledSlotIso: "2026-09-22T01:00:00.000Z",
			})
		).toBe(true)
	})

	it("still requires base validity", () => {
		expect(
			canSubmitDocumentUploadWithOfflineSchedule({
				baseValid: false,
				requiresOfflineSchedule: true,
				scheduledSlotIso: "2026-09-22T01:00:00.000Z",
			})
		).toBe(false)
	})
})
