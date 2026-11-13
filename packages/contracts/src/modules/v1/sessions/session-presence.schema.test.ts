import { describe, expect, it } from "vitest"

import {
	PresenceAnchorStatusResultSchema,
	PresenceBlockedReasonEnum,
	PresenceStatusResultSchema,
} from "./session-presence.schema"

describe("presence schemas describe location as information, not a gate", () => {
	it("lets only liveness keep the presence gate closed", () => {
		expect(PresenceBlockedReasonEnum.options).toEqual(["liveness_missing"])
		for (const reason of ["location_missing", "too_far", "counterpart_absent", "self_stale"]) {
			expect(PresenceBlockedReasonEnum.safeParse(reason).success).toBe(false)
		}
	})

	it("accepts an open gate that is far from the counterpart and has no verified location", () => {
		const result = PresenceStatusResultSchema.safeParse({
			gateOpen: true,
			self: {
				captured: false,
				fresh: false,
				locationVerified: false,
				livenessPassed: true,
				capturedAt: null,
			},
			counterpart: { present: false, fresh: false, capturedAt: null },
			counterpartRequired: true,
			withinRadius: false,
			distanceMeters: 1200,
			radiusMeters: 50,
			freshnessTtlMinutes: 15,
			blockedReason: null,
		})
		expect(result.success).toBe(true)
	})

	it("describes the ENP anchor only as recorded data, with no block reason or freshness flag", () => {
		const parsed = PresenceAnchorStatusResultSchema.parse({
			anchorCaptured: true,
			anchorCapturedAt: null,
			radiusMeters: 50,
			freshnessTtlMinutes: 15,
			blockedReason: "enp_location_missing",
			anchorFresh: false,
		})
		expect(parsed).toEqual({
			anchorCaptured: true,
			anchorCapturedAt: null,
			radiusMeters: 50,
			freshnessTtlMinutes: 15,
		})
	})
})
