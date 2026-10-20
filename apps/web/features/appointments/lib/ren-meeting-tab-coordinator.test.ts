import { describe, expect, it } from "vitest"

import {
	getRenMeetingTabStorageKey,
	isFreshRenMeetingTabLease,
	shouldShowRenMeetingTabConflict,
} from "./ren-meeting-tab-coordinator"

describe("REN meeting tab coordinator", () => {
	it("scopes ownership to the user, appointment, and role", () => {
		expect(getRenMeetingTabStorageKey("user/1", "apt/2", "enp")).toBe(
			"qlegal:ren-meeting-tab:user%2F1:apt%2F2:enp"
		)
	})

	it("treats only recent leases from another tab as conflicts", () => {
		const now = 100_000
		expect(isFreshRenMeetingTabLease({ tabId: "other", updatedAt: now - 10_000 }, now)).toBe(true)
		expect(isFreshRenMeetingTabLease({ tabId: "other", updatedAt: now - 31_000 }, now)).toBe(false)
		expect(isFreshRenMeetingTabLease({ tabId: "self", updatedAt: now }, now, "self")).toBe(false)
	})

	it("does not prompt for an empty or expired lease", () => {
		expect(shouldShowRenMeetingTabConflict(null, 100_000, "self")).toBe(false)
		expect(
			shouldShowRenMeetingTabConflict({ tabId: "other", updatedAt: 60_000 }, 100_000, "self")
		).toBe(false)
		expect(
			shouldShowRenMeetingTabConflict({ tabId: "other", updatedAt: 95_000 }, 100_000, "self")
		).toBe(true)
	})
})
