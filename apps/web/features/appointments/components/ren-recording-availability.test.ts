import { describe, expect, it } from "vitest"

import {
	renRecordingAvailable,
	shouldNudgeRenRecordingPreference,
} from "@/features/appointments/lib/ren-recording-availability"

describe("whether a meeting may be recorded", () => {
	/**
	 * A notarial act is recorded as part of the record. A consultation is privileged, and the
	 * API has always refused to record one — "Server recording is not used for consultation
	 * sessions". Three screens went on offering the checkbox anyway, so a client could ask
	 * for a recording that would never exist and a lawyer could believe one was running.
	 */
	it("never for a consultation, whatever the session mode says", () => {
		for (const sessionMode of ["remote", "hybrid", "in_person"]) {
			expect(renRecordingAvailable({ sessionMode, appointmentPurpose: "consultation" })).toBe(false)
			expect(
				shouldNudgeRenRecordingPreference({
					sessionMode,
					recordingRequested: false,
					appointmentPurpose: "consultation",
				})
			).toBe(false)
		}
	})

	it("offers it for a notarization that has video", () => {
		expect(
			renRecordingAvailable({ sessionMode: "remote", appointmentPurpose: "notarization" })
		).toBe(true)
		expect(renRecordingAvailable({ sessionMode: "hybrid" })).toBe(true)
		// Nobody is sharing a screen in a room.
		expect(renRecordingAvailable({ sessionMode: "in_person" })).toBe(false)
	})

	it("stops nudging once the box is ticked", () => {
		expect(
			shouldNudgeRenRecordingPreference({ sessionMode: "remote", recordingRequested: true })
		).toBe(false)
	})
})
