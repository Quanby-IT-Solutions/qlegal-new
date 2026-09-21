import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Availability } from "./availability"

vi.mock("@hugeicons/react", () => ({
	HugeiconsIcon: () => <span aria-hidden="true" />,
}))

vi.mock("@/features/home/components/supreme-court-podcast-card", () => ({
	SupremeCourtPodcastCard: () => <div />,
}))

vi.mock("@/features/home/components/landing-notarize-button", () => ({
	LandingNotarizeButton: ({ children }: { children: React.ReactNode }) => (
		<button type="button">{children}</button>
	),
}))

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

describe("Availability", () => {
	it("renders the updated availability messaging", () => {
		render(<Availability />)

		const brandName = screen.getByText("QLegal")
		expect(brandName.tagName).toBe("STRONG")
		expect(brandName).toHaveClass("text-primary")

		expect(
			screen.getByText(
				"Connect with clients across the Philippines and abroad. Start and manage notarization sessions anytime day or night, including weekends and holidays."
			)
		).toBeInTheDocument()

		expect(screen.getByText("Flexible Scheduling")).toBeInTheDocument()
		expect(
			screen.getByText(
				"Choose a time that works for you. Start when you’re ready and easily reschedule when plans change without the hassle of queues or fixed office hours."
			)
		).toBeInTheDocument()
	})
})
