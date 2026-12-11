import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { clientDashboardName, clientWelcomeName } from "./client-dashboard-bento"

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

	it("greets with the first name in title case", () => {
		expect(
			clientWelcomeName({
				firstName: "MICHAEL",
				middleName: "ANTHONY",
				lastName: "MAXWELL",
				name: "MICHAEL ANTHONY MAXWELL",
			} as never)
		).toBe("Michael")
		expect(clientWelcomeName({ name: "VEGA, CLARENCE BALLERAS" } as never)).toBe("Clarence")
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
		expect(clientBentoSource).toContain("grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-2")
	})

	it("wires cards and actions to real destinations", () => {
		expect(clientBentoSource).toContain("viewerSessionEntry")
		expect(clientBentoSource).toContain("UploadDocumentDialog")
		expect(clientBentoSource).toContain('"/qchat"')
		expect(clientBentoSource).toContain('"/billing-statements"')
		expect(clientBentoSource).toContain('"/recordings"')
		expect(clientBentoSource).toContain("bookAppointmentHref")
		expect(clientBentoSource).toContain('bookAppointmentHref("find-notary")')
		expect(clientBentoSource).toContain("Notarize a Document")
		expect(clientBentoSource).toContain('bookAppointmentHref("find-lawyer")')
		expect(clientBentoSource).toContain("Book a Consultation")
		expect(clientBentoSource).toContain('"/notarial-request"')
		expect(clientBentoSource).toContain("Notarial Request")
		expect(clientBentoSource).toContain("ApplyAsEnpButton")
		expect(clientBentoSource).toContain('"/enp-partner-network"')
		expect(clientBentoSource).toContain("brand.supportHours")
		expect(clientBentoSource).toContain("Supreme Court-commissioned")
		expect(clientBentoSource).toContain("verifyDocumentPageHref")
	})

	it("wraps visible titles instead of truncating them", () => {
		expect(clientBentoSource).not.toContain("truncate")
		expect(clientBentoSource).toContain("break-words")
	})

	it("uses the flat accent shell on stat and sign-up cards", () => {
		expect(clientBentoSource).not.toContain("border-t-2")
		expect(clientBentoSource).not.toContain("border-l-4")
		expect(clientBentoSource).not.toContain("surfaceEdge")
		expect(clientBentoSource).not.toContain("surfaceRail")
		expect(clientBentoSource).toContain('tone="action"')
		expect(clientBentoSource).toContain('tone="documents"')
		expect(clientBentoSource).toContain('tone="appointments"')
		expect(clientBentoSource).toContain('tone="recordings"')
		expect(clientBentoSource).toContain(
			'valueColor={actionCount > 0 ? "red" : "ink"}'
		)
		expect(clientBentoSource).toContain("FlatAccentStat")
		expect(clientBentoSource).toContain(
			"Join the ${brand.name} network and be part of a growing community of legal professionals."
		)
		expect(clientBentoSource).toContain(
			"Become a Supreme Court-commissioned Electronic Notary Public (ENP) on ${brand.name}."
		)
	})
})
