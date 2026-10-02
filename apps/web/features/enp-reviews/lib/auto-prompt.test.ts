import { afterEach, describe, expect, it } from "vitest"

import type { PendingEnpReview } from "@repo/contracts"

import { RATE_ENP_AFTER_SESSION_STORAGE_KEY } from "@/features/appointments/lib/meeting-access"

import {
	dismissReviewPrompt,
	readDismissedReviewPrompts,
	selectAutoPromptReview,
	takeEndedSessionForRating,
} from "./auto-prompt"

function pending(appointmentId: string): PendingEnpReview {
	return {
		appointmentId,
		enpUserId: `enp-${appointmentId}`,
		enpName: "Atty. Reyes",
		title: "Consultation",
		appointmentPurpose: "consultation",
		sessionMode: "remote",
		scheduledAt: "2026-09-01T10:00:00.000Z",
		endedAt: "2026-09-01T11:00:00.000Z",
	}
}

describe("selectAutoPromptReview", () => {
	const items = [pending("newest"), pending("older"), pending("oldest")]

	it("prefers the just-finished appointment even if it was dismissed", () => {
		expect(selectAutoPromptReview(items, "older", new Set(["older"]))?.appointmentId).toBe("older")
	})

	it("falls back to the newest undismissed pending review", () => {
		expect(selectAutoPromptReview(items, "missing", new Set(["newest"]))?.appointmentId).toBe(
			"older"
		)
	})

	it("returns null when everything was dismissed or nothing is pending", () => {
		expect(selectAutoPromptReview(items, null, new Set(["newest", "older", "oldest"]))).toBeNull()
		expect(selectAutoPromptReview([], null, new Set())).toBeNull()
	})
})

describe("auto-prompt session storage", () => {
	afterEach(() => sessionStorage.clear())

	it("takes the ended session id once", () => {
		sessionStorage.setItem(RATE_ENP_AFTER_SESSION_STORAGE_KEY, "apt-1")
		expect(takeEndedSessionForRating()).toBe("apt-1")
		expect(takeEndedSessionForRating()).toBeNull()
	})

	it("remembers dismissed prompts for the browser session", () => {
		dismissReviewPrompt("apt-1")
		dismissReviewPrompt("apt-2")
		dismissReviewPrompt("apt-1")
		expect([...readDismissedReviewPrompts()].toSorted()).toEqual(["apt-1", "apt-2"])
	})
})
