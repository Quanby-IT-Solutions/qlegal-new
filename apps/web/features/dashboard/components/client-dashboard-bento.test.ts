import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { clientDashboardName } from "./client-dashboard-bento"

const componentDir = path.join(process.cwd(), "features/dashboard/components")
const clientBentoSource = readFileSync(
	path.join(componentDir, "client-dashboard-bento.tsx"),
	"utf8"
)

describe("Client dashboard home", () => {
	it("greets clients with first and last name when the display name is surname-first", () => {
		expect(
			clientDashboardName({
				firstName: "CLARENCE",
				lastName: "VEGA",
				name: "VEGA, CLARENCE BALLERAS",
			} as never)
		).toBe("CLARENCE VEGA")
	})

	it("renders the home sections from the client dashboard design", () => {
		expect(clientBentoSource).toContain("Your Appointments")
		expect(clientBentoSource).toContain("Recent Transactions")
		expect(clientBentoSource).toContain("Document Verification")
		expect(clientBentoSource).toContain("Quick Actions")
		expect(clientBentoSource).toContain("Need Help?")
		expect(clientBentoSource).toContain("Are you a Lawyer?")
		expect(clientBentoSource).toContain("Want to apply as an ENP?")
	})

	it("keeps the stat row and lower sections responsive", () => {
		expect(clientBentoSource).toContain("sm:grid-cols-2 xl:grid-cols-4")
		expect(clientBentoSource).toContain("xl:grid-cols-2")
		expect(clientBentoSource).toContain("lg:grid-cols-2")
		expect(clientBentoSource).toContain("lg:col-span-2 xl:order-2 xl:col-span-1")
		expect(clientBentoSource).toContain("grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2")
	})

	it("wires cards and actions to real destinations", () => {
		expect(clientBentoSource).toContain("appointmentLobbyPath")
		expect(clientBentoSource).toContain("canAccessMeetingLobby")
		expect(clientBentoSource).toContain("UploadDocumentDialog")
		expect(clientBentoSource).toContain('"/messages"')
		expect(clientBentoSource).toContain('"/billing-statements"')
		expect(clientBentoSource).toContain('"/recordings"')
		expect(clientBentoSource).toContain("bookAppointmentHref")
		expect(clientBentoSource).toContain("ApplyAsEnpButton")
		expect(clientBentoSource).toContain("verifyDocumentPageHref")
	})

	it("wraps visible titles instead of truncating them", () => {
		expect(clientBentoSource).not.toContain("truncate")
		expect(clientBentoSource).toContain("break-words")
	})

	it("places the info banner below the welcome block", () => {
		const welcomeAt = clientBentoSource.indexOf("{welcome}")
		const bannerAt = clientBentoSource.indexOf("<EnotarizationPhNotice")
		const statsAt = clientBentoSource.indexOf("Action Required")

		expect(welcomeAt).toBeGreaterThan(-1)
		expect(bannerAt).toBeGreaterThan(welcomeAt)
		expect(statsAt).toBeGreaterThan(bannerAt)
		expect(clientBentoSource).toContain("usePhNoticeInitiallyHidden")
	})
})
