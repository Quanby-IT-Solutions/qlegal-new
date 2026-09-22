import Link from "next/link"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Problem } from "./problem"

vi.mock("@/features/home/components/pillars-enp-verify-qr", () => ({
	PillarsEnpVerifyQr: () => (
		<Link href="/verify/enp-commission" aria-label="Scan QR code to verify ENP commission status">
			{"Verify ENP Commission"}
		</Link>
	),
}))

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

describe("Problem", () => {
	it("shows ENP commission QR link and document verification button", () => {
		render(<Problem />)

		expect(
			screen.getByRole("link", { name: /scan qr code to verify enp commission status/i })
		).toHaveAttribute("href", "/verify/enp-commission")

		const verifyDocLink = screen.getByRole("link", {
			name: /verify a QLegal notarized document/i,
		})
		expect(verifyDocLink).toHaveAttribute("href", "/verify/document")
	})

	it("uses natural alignment and QLegal branding for the enterprise cards", () => {
		render(<Problem />)

		const highVolumeCard = screen.getByRole("heading", {
			name: "High-Volume Notarization",
		}).parentElement
		const integrationCard = screen.getByRole("heading", {
			name: "Enterprise-Ready Integration",
		}).parentElement
		const firstCard = screen.getByRole("heading", { name: "Notarize in Minutes" }).parentElement

		expect(highVolumeCard?.querySelector("p")).toHaveClass("text-left")
		expect(integrationCard?.querySelector("p")).toHaveClass("text-left")
		expect(firstCard?.querySelector("p")).toHaveClass("text-justify")
		expect(screen.getByRole("link", { name: "Explore QLegal for Business" })).toHaveAttribute(
			"href",
			"/talk-to-sales"
		)
		expect(screen.queryByText("Explore Quanby Legal for Business")).not.toBeInTheDocument()
	})
})
