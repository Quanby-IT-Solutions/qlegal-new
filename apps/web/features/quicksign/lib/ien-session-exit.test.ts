import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { exitIenSession } from "./ien-session-exit"

const REVIEW_BOOTSTRAP_KEY = "qlegal-review-quicksign-bootstrap"
const QUICKSIGN_SESSION_KEY = "qlegal-quicksign-wizard-session:v2"
const REVIEW_INITIATED_KEY = "qs-review-all-initiated:review-1"
const OTHER_REVIEW_INITIATED_KEY = "qs-review-all-initiated:review-2"

describe("exitIenSession", () => {
	beforeEach(() => {
		sessionStorage.clear()
	})

	afterEach(() => {
		sessionStorage.clear()
	})

	it("clears IEN session storage and navigates to appointments", () => {
		const navigate = vi.fn()
		sessionStorage.setItem(REVIEW_BOOTSTRAP_KEY, "{}")
		sessionStorage.setItem(QUICKSIGN_SESSION_KEY, "{}")
		sessionStorage.setItem(REVIEW_INITIATED_KEY, "1")
		sessionStorage.setItem(OTHER_REVIEW_INITIATED_KEY, "1")

		exitIenSession({ navigate, reviewRequestId: "review-1" })

		expect(sessionStorage.getItem(REVIEW_BOOTSTRAP_KEY)).toBeNull()
		expect(sessionStorage.getItem(QUICKSIGN_SESSION_KEY)).toBeNull()
		expect(sessionStorage.getItem(REVIEW_INITIATED_KEY)).toBeNull()
		expect(sessionStorage.getItem(OTHER_REVIEW_INITIATED_KEY)).toBe("1")
		expect(navigate).toHaveBeenCalledWith("/appointments")
	})

	it("clears all review initiated keys when no active review is available", () => {
		const navigate = vi.fn()
		sessionStorage.setItem(REVIEW_INITIATED_KEY, "1")
		sessionStorage.setItem(OTHER_REVIEW_INITIATED_KEY, "1")

		exitIenSession({ navigate })

		expect(sessionStorage.getItem(REVIEW_INITIATED_KEY)).toBeNull()
		expect(sessionStorage.getItem(OTHER_REVIEW_INITIATED_KEY)).toBeNull()
		expect(navigate).toHaveBeenCalledWith("/appointments")
	})
})
