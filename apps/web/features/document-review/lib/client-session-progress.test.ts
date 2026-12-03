import { describe, expect, it } from "vitest"

import {
	CLIENT_SESSION_PROGRESS_STEPS,
	clientSessionProgressIndex,
} from "./client-session-progress"

const base = {
	notarizationComplete: false,
	meetingStatus: "confirmed",
	sessionLive: false,
	startWindowOpen: false,
}

describe("clientSessionProgressIndex", () => {
	it("waits on the QChat session link while the meeting is scheduled", () => {
		expect(clientSessionProgressIndex(base)).toBe(1)
	})

	it("moves to Signing once the start window opens or the session is live", () => {
		expect(clientSessionProgressIndex({ ...base, startWindowOpen: true })).toBe(2)
		expect(clientSessionProgressIndex({ ...base, sessionLive: true })).toBe(2)
		expect(clientSessionProgressIndex({ ...base, meetingStatus: "in_session" })).toBe(2)
	})

	it("marks every step done when notarization is complete or the meeting ended", () => {
		expect(clientSessionProgressIndex({ ...base, notarizationComplete: true })).toBe(
			CLIENT_SESSION_PROGRESS_STEPS.length
		)
		expect(clientSessionProgressIndex({ ...base, meetingStatus: "ended" })).toBe(
			CLIENT_SESSION_PROGRESS_STEPS.length
		)
	})
})
