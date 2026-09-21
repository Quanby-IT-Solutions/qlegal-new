import {
	assertHypervergeResultsBudget,
	HypervergeResultsRateLimitedError,
	resetHypervergeResultsRateLimitForTests,
	tryAcquireHypervergeResultsCalls,
} from "./hyperverge-results-rate-limit"

describe("hyperverge-results-rate-limit", () => {
	const prevRpm = process.env.HYPERVERGE_RESULTS_MAX_RPM

	beforeEach(() => {
		resetHypervergeResultsRateLimitForTests()
		process.env.HYPERVERGE_RESULTS_MAX_RPM = "5"
	})

	afterAll(() => {
		if (prevRpm === undefined) delete process.env.HYPERVERGE_RESULTS_MAX_RPM
		else process.env.HYPERVERGE_RESULTS_MAX_RPM = prevRpm
		resetHypervergeResultsRateLimitForTests()
	})

	it("allows calls within the RPM budget", () => {
		expect(tryAcquireHypervergeResultsCalls(2)).toBe(true)
		expect(tryAcquireHypervergeResultsCalls(2)).toBe(true)
		expect(tryAcquireHypervergeResultsCalls(1)).toBe(true)
	})

	it("denies when budget is exhausted", () => {
		expect(tryAcquireHypervergeResultsCalls(5)).toBe(true)
		expect(tryAcquireHypervergeResultsCalls(1)).toBe(false)
		expect(() => assertHypervergeResultsBudget(1)).toThrow(HypervergeResultsRateLimitedError)
	})
})
