import { describe, expect, it } from "vitest"

import { shouldShowNotieOnPathname } from "./global-notie-widget"

describe("shouldShowNotieOnPathname", () => {
	it("shows Notie on public, auth, client, and ENP routes", () => {
		for (const path of [
			"/",
			"/login",
			"/register",
			"/mfa",
			"/verify-email",
			"/platform-entry",
			"/verify",
			"/dashboard",
			"/transactions",
			"/transactions/create",
			"/appointments",
			"/appointments/apt-1",
			"/recordings",
			"/notarized",
			"/qchat",
			"/billing-statements",
			"/templates",
			"/available-documents",
		]) {
			expect(shouldShowNotieOnPathname(path), path).toBe(true)
		}
	})

	it("hides Notie on internal staff portals, maintenance, and live video/signing screens", () => {
		for (const path of [
			"/admin",
			"/admin/users",
			"/accounting",
			"/accounting/invoices",
			"/sales",
			"/sales/leads",
			"/warehouse",
			"/compliance",
			"/compliance/enbs",
			"/maintenance",
			"/unsupported-browser",
			"/appointments/apt-1/meeting",
			"/commission-hearings/h-1/meeting",
			"/notarized/requests/r-1/meeting",
			"/appointments/apt-1/qsign-sign",
			"/appointments/apt-1/ien-sign",
			"/appointments/apt-1/enb-sign",
			"/appointments/apt-1/qsign-plot",
			"/ien-session/sign",
		]) {
			expect(shouldShowNotieOnPathname(path), path).toBe(false)
		}
	})
})
