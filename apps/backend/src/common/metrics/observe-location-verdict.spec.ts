import type { MetricsService } from "./metrics.service"
import {
	bindLocationMetrics,
	recordLocationAdvisorySignal,
	recordLocationVerdict,
	recordUploadLocationEvent,
	withReputationMetrics,
} from "./observe-location-verdict"

describe("observe-location-verdict recorders", () => {
	it("are silent no-ops until the metrics service is bound", async () => {
		expect(() =>
			recordUploadLocationEvent({ event: "verify_allowed", reason: "in_philippines" })
		).not.toThrow()
		expect(() => recordLocationVerdict({ reason: "x", allowed: true })).not.toThrow()
		expect(() => recordLocationAdvisorySignal("hosting")).not.toThrow()
		await expect(
			withReputationMetrics(
				"p",
				"o",
				() => true,
				async () => "ok"
			)
		).resolves.toBe("ok")
	})

	describe("once bound", () => {
		const observeUploadLocationEvent = jest.fn()
		const observeLocationVerdict = jest.fn()
		const observeProviderCall = jest.fn()

		beforeEach(() => {
			jest.clearAllMocks()
			bindLocationMetrics({
				observeUploadLocationEvent,
				observeLocationVerdict,
				observeProviderCall,
				observeLocationAdvisorySignal: jest.fn(),
			} as unknown as MetricsService)
		})

		it("recordUploadLocationEvent forwards to the upload counter only", () => {
			recordUploadLocationEvent({ event: "verify_blocked", reason: "outside_philippines" })
			recordUploadLocationEvent({ event: "enforcement_rejected", reason: "enterprise_intake" })

			expect(observeUploadLocationEvent).toHaveBeenNthCalledWith(1, {
				event: "verify_blocked",
				reason: "outside_philippines",
			})
			expect(observeUploadLocationEvent).toHaveBeenNthCalledWith(2, {
				event: "enforcement_rejected",
				reason: "enterprise_intake",
			})
			expect(observeLocationVerdict).not.toHaveBeenCalled()
		})

		it("recordLocationVerdict stays on the lobby counter, untouched by upload events", () => {
			recordLocationVerdict({ reason: "in_philippines", allowed: true })
			expect(observeLocationVerdict).toHaveBeenCalledWith({
				reason: "in_philippines",
				allowed: true,
			})
			expect(observeUploadLocationEvent).not.toHaveBeenCalled()
		})
	})
})
