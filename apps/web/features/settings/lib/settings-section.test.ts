import { describe, expect, it } from "vitest"

import { settingsSectionFromParam } from "./settings-section"

const ALLOWED = ["account", "security", "appearance", "notifications", "support"]

describe("settingsSectionFromParam", () => {
	it("opens notifications from the query the sidebar link sets", () => {
		expect(settingsSectionFromParam("notifications", ALLOWED)).toBe("notifications")
	})

	it("falls back to account for a missing or unknown section", () => {
		expect(settingsSectionFromParam(null, ALLOWED)).toBe("account")
		expect(settingsSectionFromParam("billing", ALLOWED)).toBe("account")
	})
})
