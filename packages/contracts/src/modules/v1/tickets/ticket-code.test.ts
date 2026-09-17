import { describe, expect, it } from "vitest"

import { formatTicketCode } from "./ticket-code.js"

describe("formatTicketCode", () => {
	it.each([
		["auth", 1, "AUTH-1-TICKET"],
		["appointment", 42, "APPT-42-TICKET"],
		["other", 999, "OTHER-999-TICKET"],
	] as const)("formats %s ticket %i as %s", (category, id, expected) => {
		expect(formatTicketCode(category, id)).toBe(expected)
	})
})
