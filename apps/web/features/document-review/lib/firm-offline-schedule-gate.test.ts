import { canSubmitDocumentUploadWithOfflineSchedule } from "./firm-offline-schedule-gate"

describe("canSubmitDocumentUploadWithOfflineSchedule", () => {
	it("allows immediate firm send without a slot (form always passes requiresOfflineSchedule false)", () => {
		expect(
			canSubmitDocumentUploadWithOfflineSchedule({
				baseValid: true,
				requiresOfflineSchedule: false,
				scheduledSlotIso: null,
			})
		).toBe(true)
	})

	it("still blocks when a caller opts into requiresOfflineSchedule without a slot", () => {
		expect(
			canSubmitDocumentUploadWithOfflineSchedule({
				baseValid: true,
				requiresOfflineSchedule: true,
				scheduledSlotIso: null,
			})
		).toBe(false)
	})

	it("allows submit when a caller opts into requiresOfflineSchedule and a slot is selected", () => {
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
				requiresOfflineSchedule: false,
				scheduledSlotIso: null,
			})
		).toBe(false)
	})
})
