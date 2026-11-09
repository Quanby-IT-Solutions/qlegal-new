import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { NotarialCredentialsRequiredDialog } from "./notarial-credentials-required-dialog"

function enp(overrides: Partial<UserProfile> = {}): UserProfile {
	return {
		role: "enp",
		rollNumber: "29395",
		rollDate: "2026-10-10",
		commissionNumber: "NPN-2026-00013",
		commissionExpiry: "2027-06-05",
		ptrNumber: "6034312",
		ptrLocation: "Mandaluyong City",
		ptrDate: "2026-09-30",
		ibpNumber: "583375",
		ibpDate: "Dec 18, 2024 (for 2025)",
		ibpChapter: "Albay Chapter",
		mcleStatus: "practicing",
		mclePeriod: "Valid until 12/30/2026",
		mcleNumber: "VIII-0012345",
		mcleDate: "2025-04-14",
		officeAddress: "Notarial Office",
		commissionArea: "Makati City, Metro Manila",
		ulasCompliance: null,
		...overrides,
	} as unknown as UserProfile
}

describe("NotarialCredentialsRequiredDialog", () => {
	it("lists missing credentials and links to the notarial profile section", () => {
		render(
			<NotarialCredentialsRequiredDialog open onOpenChange={vi.fn()} profile={enp()} />
		)

		expect(
			screen.getByRole("heading", { name: "Complete MCLE / ULAS credentials" })
		).toBeInTheDocument()
		expect(screen.getByText("ULAS compliance")).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Complete notarial credentials" })).toHaveAttribute(
			"href",
			"/profile?focus=notarial"
		)
	})
})
