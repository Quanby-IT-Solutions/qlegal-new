import { describe, expect, it } from "@jest/globals"

import { collectKycFailureSignals, mapKycDecisionReason } from "./map-kyc-decision-reason"

describe("mapKycDecisionReason", () => {
	it.each([
		["Selfie Validation: Liveness failed with high confidence", "liveness_failed"],
		["Front: Document Not detected", "id_unreadable"],
		["Front: ID blurred", "id_unreadable"],
		["Selfie - ID Match: Face match failed", "face_mismatch"],
		["Front: Face not clear in ID image", "id_unreadable"],
		["Captured From Screen", "id_unreadable"],
	] as const)("maps %s to %s", (flag, code) => {
		expect(mapKycDecisionReason({ flags: [flag] })).toBe(code)
	})

	it("keeps the priority order when several flags are present", () => {
		expect(
			mapKycDecisionReason({
				faceDedupe: true,
				flags: ["Front: ID blurred", "Selfie Validation: Liveness failed with high confidence"],
			})
		).toBe("duplicate_account")
		expect(
			mapKycDecisionReason({
				failureReason: "ID expired",
				flags: ["Front: ID blurred"],
			})
		).toBe("id_expired")
		expect(
			mapKycDecisionReason({
				flags: [
					"Selfie Validation: Liveness failed with high confidence",
					"Front: Document Not detected",
				],
			})
		).toBe("id_unreadable")
		expect(
			mapKycDecisionReason({
				flags: ["Selfie - ID Match: Face match failed", "no live face"],
			})
		).toBe("face_mismatch")
	})

	it("maps glare, cropped, OCR, spoof, and printed photo", () => {
		expect(mapKycDecisionReason({ flags: ["Front: glare on the card"] })).toBe("id_unreadable")
		expect(mapKycDecisionReason({ flags: ["Front: ID cropped"] })).toBe("id_unreadable")
		expect(mapKycDecisionReason({ flags: ["OCR failed"] })).toBe("id_unreadable")
		expect(mapKycDecisionReason({ flags: ["Spoof detected"] })).toBe("liveness_failed")
		expect(mapKycDecisionReason({ flags: ["Printed photo"] })).toBe("liveness_failed")
	})

	it("uses an explicit admin code and otherwise falls back to other", () => {
		expect(mapKycDecisionReason({ explicitCode: "face_mismatch", faceDedupe: true })).toBe(
			"face_mismatch"
		)
		expect(mapKycDecisionReason({ flags: ["something unexpected"] })).toBe("other")
		expect(mapKycDecisionReason({})).toBe("other")
	})

	it("reads flagsFound without returning the raw strings as the customer code", () => {
		const signals = collectKycFailureSignals({
			result: {
				flagsFound: [
					{
						module: "module_liveness",
						flags: { liveness: "Liveness failed with high confidence" },
					},
				],
				failureReason: "auto_declined",
			},
		})
		expect(signals.some(flag => /liveness failed/i.test(flag))).toBe(true)
		expect(mapKycDecisionReason({ flags: signals })).toBe("liveness_failed")
	})
})
