import {
	recordLivenessOutputFetchAttempt,
	resetLivenessOutputCooldownForTests,
	shouldAttemptLivenessOutputFetch,
} from "./liveness-output-cooldown"

describe("liveness-output-cooldown", () => {
	const prev = process.env.HYPERVERGE_LIVENESS_OUTPUT_COOLDOWN_MS

	beforeEach(() => {
		resetLivenessOutputCooldownForTests()
		process.env.HYPERVERGE_LIVENESS_OUTPUT_COOLDOWN_MS = "5000"
	})

	afterAll(() => {
		if (prev === undefined) delete process.env.HYPERVERGE_LIVENESS_OUTPUT_COOLDOWN_MS
		else process.env.HYPERVERGE_LIVENESS_OUTPUT_COOLDOWN_MS = prev
		resetLivenessOutputCooldownForTests()
	})

	it("allows the first attempt and blocks within the cooldown window", () => {
		const now = 1_000_000
		expect(shouldAttemptLivenessOutputFetch("TID_1", now)).toBe(true)
		recordLivenessOutputFetchAttempt("TID_1", now)
		expect(shouldAttemptLivenessOutputFetch("TID_1", now + 1_000)).toBe(false)
		expect(shouldAttemptLivenessOutputFetch("TID_1", now + 5_000)).toBe(true)
	})

	it("tracks transactionIds independently", () => {
		const now = 2_000_000
		recordLivenessOutputFetchAttempt("A", now)
		expect(shouldAttemptLivenessOutputFetch("A", now + 100)).toBe(false)
		expect(shouldAttemptLivenessOutputFetch("B", now + 100)).toBe(true)
	})
})
