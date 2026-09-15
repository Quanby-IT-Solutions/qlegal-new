import type { MetricsService } from "./metrics.service"
import { bindProviderMetrics, withProviderMetrics } from "./observe-provider-call"

describe("withProviderMetrics", () => {
	it("records success and error outcomes", async () => {
		const observeProviderCall = jest.fn()
		bindProviderMetrics({ observeProviderCall } as unknown as MetricsService)

		await expect(withProviderMetrics("demo", "op", async () => "ok")).resolves.toBe("ok")
		await expect(
			withProviderMetrics("demo", "op", async () => {
				throw new Error("boom")
			})
		).rejects.toThrow("boom")

		expect(observeProviderCall).toHaveBeenCalledTimes(2)
		expect(observeProviderCall.mock.calls[0][0]).toMatchObject({
			provider: "demo",
			operation: "op",
			success: true,
		})
		expect(observeProviderCall.mock.calls[1][0]).toMatchObject({
			provider: "demo",
			operation: "op",
			success: false,
		})
	})
})
