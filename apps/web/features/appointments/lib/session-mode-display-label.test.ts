import { describe, expect, it } from "vitest"

import { sessionModeDisplayLabel } from "./labels"

describe("sessionModeDisplayLabel", () => {
	it("keeps the plain labels for remote and in-person sessions", () => {
		expect(
			sessionModeDisplayLabel({ sessionMode: "remote", clientAppearanceMode: null }, "client")
		).toBe("Remote")
		expect(
			sessionModeDisplayLabel({ sessionMode: "in_person", clientAppearanceMode: null }, "enp")
		).toBe("In-Person")
	})

	it("always shows the notary as Hybrid - REN", () => {
		expect(
			sessionModeDisplayLabel({ sessionMode: "hybrid", clientAppearanceMode: "in_person" }, "enp")
		).toBe("Hybrid - REN")
	})

	it("shows the booking client's own mode", () => {
		expect(
			sessionModeDisplayLabel(
				{ sessionMode: "hybrid", clientAppearanceMode: "in_person" },
				"client"
			)
		).toBe("Hybrid - IEN")
		expect(
			sessionModeDisplayLabel({ sessionMode: "hybrid", clientAppearanceMode: "remote" }, "client")
		).toBe("Hybrid - REN")
	})

	it("shows an invited participant the mode the client and notary assigned them", () => {
		const hybrid = { sessionMode: "hybrid" as const, clientAppearanceMode: "in_person" as const }
		expect(sessionModeDisplayLabel(hybrid, "other", "remote")).toBe("Hybrid - REN")
		expect(sessionModeDisplayLabel(hybrid, "other", "in_person")).toBe("Hybrid - IEN")
	})

	it("falls back to Hybrid when the viewer's mode is unknown", () => {
		expect(
			sessionModeDisplayLabel({ sessionMode: "hybrid", clientAppearanceMode: "remote" }, "other")
		).toBe("Hybrid")
		expect(
			sessionModeDisplayLabel({ sessionMode: "hybrid", clientAppearanceMode: null }, "client")
		).toBe("Hybrid")
	})
})
