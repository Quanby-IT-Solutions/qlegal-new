import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
	clientDashboardName,
	clientWelcomeName,
	resolveClientActionHref,
} from "./client-dashboard-bento"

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

	it("renders the concise client dashboard sections", () => {
		expect(clientBentoSource).toContain("Start a Notarization")
		expect(clientBentoSource).toContain("Upcoming Appointments")
		expect(clientBentoSource).toContain("Recent Transactions")
		expect(clientBentoSource).toContain("Document Verification")
		expect(clientBentoSource).toContain("Identity Verified")
		expect(clientBentoSource).toContain("Verify Identity")
		expect(clientBentoSource).toContain("Are you a Lawyer?")
		expect(clientBentoSource).toContain("Want to apply as an ENP?")
	})

	it("drops the Need Help? card and the duplicate Notarize a Document CTA", () => {
		expect(clientBentoSource).not.toContain("Need Help?")
		expect(clientBentoSource).not.toContain("Quick Actions")
		expect(clientBentoSource).not.toContain("Notarize a Document")
	})

	it("embeds the real create-transaction flow and keeps the layout responsive", () => {
		expect(clientBentoSource).toContain("<CreateTransactionPage embedded />")
		expect(clientBentoSource).toContain("grid grid-cols-2 gap-3 lg:grid-cols-4")
		expect(clientBentoSource).toContain("grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5")
		expect(clientBentoSource).toContain("lg:col-span-7")
		expect(clientBentoSource).toContain("lg:col-span-5")
		expect(clientBentoSource).toContain("whitespace-nowrap uppercase")
	})

	it("wires cards and actions to real destinations", () => {
		expect(clientBentoSource).toContain("viewerSessionEntry")
		expect(clientBentoSource).toContain('"/qchat"')
		expect(clientBentoSource).toContain('"/billing-statements"')
		expect(clientBentoSource).toContain('"/recordings"')
		expect(clientBentoSource).toContain("bookAppointmentHref")
		expect(clientBentoSource).toContain('"/transactions/create" as Route')
		expect(clientBentoSource).toContain('bookAppointmentHref("find-lawyer")')
		expect(clientBentoSource).toContain("Book a consultation")
		expect(clientBentoSource).toContain('"/notarial-request"')
		expect(clientBentoSource).toContain("Certified true copy")
		expect(clientBentoSource).toContain("ApplyAsEnpButton")
		expect(clientBentoSource).toContain('"/enp-partner-network"')
		expect(clientBentoSource).toContain("verifyDocumentPageHref")
	})

	it("wraps visible titles instead of truncating them", () => {
		expect(clientBentoSource).not.toContain("truncate")
		expect(clientBentoSource).toContain("break-words")
	})

	it("uses slim bordered metric tiles with an accent only when action is needed", () => {
		expect(clientBentoSource).not.toContain("border-t-2")
		expect(clientBentoSource).not.toContain("border-l-4")
		expect(clientBentoSource).not.toContain("surfaceEdge")
		expect(clientBentoSource).not.toContain("surfaceRail")
		expect(clientBentoSource).not.toContain("FlatAccentStat")
		expect(clientBentoSource).toContain("alert={actionCount > 0}")
		expect(clientBentoSource).toContain('label="Action Required"')
		expect(clientBentoSource).toContain('label="Documents"')
		expect(clientBentoSource).toContain('label="Appointments"')
		expect(clientBentoSource).toContain('label="Recordings"')
		expect(clientBentoSource).toContain("Join the {brand.name} network")
		expect(clientBentoSource).toContain("PROMO_DISMISS_KEY")
	})

	it("deep-links Action Required directly to a waiting quote when identity and signatures are clear", () => {
		expect(
			resolveClientActionHref({
				identityNeedsAction: false,
				kycHref: "/profile?focus=kyc" as never,
				firstPendingInviteHref: null,
				pendingSignatures: 0,
				signingHref: "/transactions?view=signing" as never,
				reviews: [{ id: "rev-99", status: "quote_sent" }],
				appointments: [],
				appointmentsHref: "/transactions" as never,
			})
		).toBe("/upload-document/rev-99")

		expect(
			resolveClientActionHref({
				identityNeedsAction: false,
				kycHref: "/profile?focus=kyc" as never,
				firstPendingInviteHref: null,
				pendingSignatures: 0,
				signingHref: "/transactions?view=signing" as never,
				reviews: [],
				appointments: [{ id: "apt-42", status: "quote_sent" }],
				appointmentsHref: "/transactions" as never,
			})
		).toBe("/appointments/apt-42")
	})
})
