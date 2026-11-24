import { describe, expect, it } from "vitest"

import {
	MEETING_ENDED_BY_ENP_COPY,
	meetingEndedByEnpDescription,
} from "./meeting-ended-by-enp-copy"

describe("meetingEndedByEnpDescription", () => {
	it("returns appointments copy for the booking client", () => {
		expect(meetingEndedByEnpDescription(false)).toBe(MEETING_ENDED_BY_ENP_COPY.client.description)
		expect(meetingEndedByEnpDescription(false)).toMatch(/appointments/i)
	})

	it("returns dashboard copy for invited guests and witnesses", () => {
		expect(meetingEndedByEnpDescription(true)).toBe(MEETING_ENDED_BY_ENP_COPY.guest.description)
		expect(meetingEndedByEnpDescription(true)).toMatch(/dashboard/i)
	})
})
