import { toDoconchainThrottleUserMessage } from "./doconchain-throttle-user-message.js"

describe("toDoconchainThrottleUserMessage", () => {
	it("extracts remaining seconds from the 401 generate/token cooldown failure", () => {
		const msg = toDoconchainThrottleUserMessage(
			"enp@example.com: 401 DocOnChain refused /generate/token; retry in ~45s"
		)
		expect(msg).toBe(
			"The signing service is temporarily busy and briefly unavailable. Please try again in about 45 seconds."
		)
	})

	it("extracts remaining seconds from the 429 rate-limit cooldown failure", () => {
		const msg = toDoconchainThrottleUserMessage(
			"enp@example.com: 429 DocOnChain rate limit; retry in ~12s"
		)
		expect(msg).toContain("try again in about 12 seconds")
	})

	it("reads the DoconchainRateLimitedError 'please wait about N seconds' message", () => {
		const msg = toDoconchainThrottleUserMessage(
			"DocOnChain is busy right now. Please wait about 30 seconds and try again."
		)
		expect(msg).toContain("in about 30 seconds")
	})

	it("uses singular 'second' when exactly one second remains", () => {
		const msg = toDoconchainThrottleUserMessage("429 too many requests; retry in ~1s")
		expect(msg).toContain("in about 1 second.")
	})

	it("falls back to 'about a minute' when a throttle has no parseable seconds", () => {
		const msg = toDoconchainThrottleUserMessage("DocOnChain E_TOO_MANY_REQUESTS")
		expect(msg).toBe(
			"The signing service is temporarily busy and briefly unavailable. Please try again in about a minute."
		)
	})

	it("returns null for a genuine unauthorized/provisioning 401 (no cooldown)", () => {
		expect(
			toDoconchainThrottleUserMessage(
				"enp@example.com: 401 E_UNAUTHORIZED_ACCESS"
			)
		).toBeNull()
	})

	it("returns null for a payload/PDF rejection", () => {
		expect(
			toDoconchainThrottleUserMessage(
				"DC create project 400: The uploaded PDF is corrupted or encrypted."
			)
		).toBeNull()
	})

	it("returns null for empty input", () => {
		expect(toDoconchainThrottleUserMessage("")).toBeNull()
	})
})
