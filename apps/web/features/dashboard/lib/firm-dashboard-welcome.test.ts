import { describe, expect, it } from "vitest"

import { firmDashboardWelcome } from "./firm-dashboard-welcome"

describe("firmDashboardWelcome", () => {
	it("uses firm headline and tagline when set", () => {
		expect(
			firmDashboardWelcome({
				welcomeName: "Ana",
				dashboardHeadline: "Welcome to Santos Law",
				dashboardTagline: "Your notarization portal.",
			})
		).toEqual({
			headline: "Welcome to Santos Law",
			tagline: "Your notarization portal.",
		})
	})

	it("falls back to personal welcome when firm copy is blank", () => {
		expect(
			firmDashboardWelcome({
				welcomeName: "Ana",
				dashboardHeadline: "  ",
				dashboardTagline: null,
			})
		).toEqual({
			headline: "Welcome back, Ana!",
			tagline: "Manage your notarizations, documents, and appointments in one place.",
		})
	})
})
