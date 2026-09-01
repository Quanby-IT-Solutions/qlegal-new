import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Problem } from "./problem"

vi.mock("@/features/home/components/pillars-enp-verify-qr", () => ({
	PillarsEnpVerifyQr: () => (
		<a href="/verify/enp-commission" aria-label="Scan QR code to verify ENP commission status">
			Verify ENP Commission
		</a>
	),
}))

describe("Problem", () => {
	it("shows ENP commission QR link and document verification button", () => {
		render(<Problem />)

		expect(
			screen.getByRole("link", { name: /scan qr code to verify enp commission status/i })
		).toHaveAttribute("href", "/verify/enp-commission")

		const verifyDocLink = screen.getByRole("link", {
			name: /verify a quanby legal notarized document/i,
		})
		expect(verifyDocLink).toHaveAttribute("href", "/verify/document")
	})
})
