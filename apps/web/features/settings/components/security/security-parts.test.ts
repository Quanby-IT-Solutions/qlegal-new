import { describe, expect, it } from "vitest"

import { formatRelativeShort } from "./security-parts"

describe("formatRelativeShort", () => {
	const now = Date.parse("2026-11-17T12:00:00Z")
	it.each([
		["2026-11-17T11:59:30Z", "just now"],
		["2026-11-17T11:55:00Z", "5 minutes ago"],
		["2026-11-17T10:00:00Z", "2 hours ago"],
		["2026-11-14T12:00:00Z", "3 days ago"],
	])("%s → %s", (iso, label) => {
		expect(formatRelativeShort(iso, now)).toBe(label)
	})
})
