import { describe, expect, it } from "vitest"

import { resolveQuickSignPageMode } from "./quicksign-page-mode"

describe("resolveQuickSignPageMode", () => {
	it("uses IEN chrome and redirects when IEN route has no resumable IEN session", () => {
		const mode = resolveQuickSignPageMode({
			mode: "ien-session",
			sessionReady: true,
			ienFromReview: false,
			pendingIenChrome: false,
		})

		expect(mode).toEqual({
			showAsIenSession: true,
			showStandaloneWizard: false,
			showWizardProgress: false,
			shouldRedirectToAppointments: true,
			title: "IEN Session",
			description: "Performing in-person electronic notarization with the principal.",
			restoringLabel: "Restoring your IEN session…",
		})
	})

	it("uses IEN chrome without redirect when an IEN session is restored", () => {
		const mode = resolveQuickSignPageMode({
			mode: "ien-session",
			sessionReady: true,
			ienFromReview: true,
			pendingIenChrome: false,
		})

		expect(mode.showAsIenSession).toBe(true)
		expect(mode.showStandaloneWizard).toBe(false)
		expect(mode.showWizardProgress).toBe(false)
		expect(mode.shouldRedirectToAppointments).toBe(false)
		expect(mode.title).toBe("IEN Session")
	})

	it("keeps standalone QuickSign chrome for legacy internal mode", () => {
		const mode = resolveQuickSignPageMode({
			mode: "standalone",
			sessionReady: true,
			ienFromReview: false,
			pendingIenChrome: false,
		})

		expect(mode.showAsIenSession).toBe(false)
		expect(mode.showStandaloneWizard).toBe(true)
		expect(mode.showWizardProgress).toBe(true)
		expect(mode.shouldRedirectToAppointments).toBe(false)
		expect(mode.title).toBe("QuickSign")
	})
})
