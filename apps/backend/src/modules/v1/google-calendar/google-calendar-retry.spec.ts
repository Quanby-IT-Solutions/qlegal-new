import { classifyGoogleCalendarError, retryDelayMs } from "./google-calendar-retry"

describe("google calendar retry policy", () => {
	it("retries transient Google failures", () => {
		expect(classifyGoogleCalendarError({ code: 429 })).toBe("retry")
		expect(classifyGoogleCalendarError({ response: { status: 503 } })).toBe("retry")
	})

	it("requires reconnection for invalid credentials", () => {
		expect(classifyGoogleCalendarError({ code: 401 })).toBe("reauthorize")
	})

	it("does not retry permanent permission errors", () => {
		expect(classifyGoogleCalendarError({ code: 403 })).toBe("permanent")
		expect(classifyGoogleCalendarError({ code: 404 })).toBe("permanent")
	})

	it("uses capped exponential retry delays", () => {
		expect(retryDelayMs(1)).toBe(1_000)
		expect(retryDelayMs(2)).toBe(2_000)
		expect(retryDelayMs(10)).toBe(60_000)
	})
})
