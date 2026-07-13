jest.mock("@/config/env.config", () => ({
	env: {
		LIVEKIT_WEBRTC_PHP_PER_MIN: 0.029,
		LIVEKIT_EGRESS_TRANSCODE_PHP_PER_MIN: 1.16,
		LIVEKIT_BANDWIDTH_PHP_PER_GB: 6.96,
		LIVEKIT_DEFAULT_BANDWIDTH_GB_PER_SESSION: 3,
	},
}))

import {
	billableMinutesFromSeconds,
	computeLiveKitRoomCost,
} from "./livekit-cost"

describe("billableMinutesFromSeconds", () => {
	it("rounds up partial minutes per LiveKit billing", () => {
		expect(billableMinutesFromSeconds(10)).toBe(1)
		expect(billableMinutesFromSeconds(70)).toBe(2)
		expect(billableMinutesFromSeconds(60)).toBe(1)
		expect(billableMinutesFromSeconds(61)).toBe(2)
	})

	it("sums three 70-second spans to 6 billable minutes", () => {
		const total = [70, 70, 70].reduce((sum, s) => sum + billableMinutesFromSeconds(s), 0)
		expect(total).toBe(6)
	})
})

describe("computeLiveKitRoomCost", () => {
	it("computes webrtc, egress, and bandwidth directly in PHP", () => {
		const snapshot = computeLiveKitRoomCost({
			webrtcBillableMinutes: 8,
			egressBillableMinutes: 0,
			estimatedBandwidthGb: 3,
		})

		const expectedPhp = 8 * 0.029 + 3 * 6.96
		expect(snapshot.estimatedCostPhp).toBeCloseTo(expectedPhp, 2)
	})
})
