import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { LandingDeferredSections } from "./landing-deferred-sections"

vi.mock("@/features/home/ens-commission-announcement", () => ({
	EnsCommissionAnnouncement: ({ isLoggedIn }: { isLoggedIn?: boolean }) => (
		<section data-testid="ens">ENS {String(Boolean(isLoggedIn))}</section>
	),
}))
vi.mock("@/features/home/online-enotarization-highlights", () => ({
	OnlineEnotarizationHighlights: () => <section data-testid="online-enotarization" />,
}))
vi.mock("@/features/home/trusted-by", () => ({
	TrustedBy: () => <section data-testid="trusted" />,
}))
vi.mock("@/features/home/problem", () => ({ Problem: () => <section data-testid="problem" /> }))
vi.mock("@/features/home/how-it-works", () => ({
	HowItWorks: () => <section data-testid="how-it-works" />,
}))
vi.mock("@/features/home/components/deferred-demo-video", () => ({
	DeferredDemoVideo: () => <section data-testid="demo-video" />,
}))
vi.mock("@/features/home/features", () => ({ Features: () => <section data-testid="features" /> }))
vi.mock("@/features/home/security", () => ({
	Security: () => <section id="security" data-testid="security" />,
}))
vi.mock("@/features/home/availability", () => ({
	Availability: () => <section data-testid="availability" />,
}))
vi.mock("@/features/home/final-cta", () => ({
	FinalCTA: ({ homeHref }: { homeHref: string }) => (
		<section data-testid="final-cta">Final {homeHref}</section>
	),
}))
vi.mock("@/features/home/footer", () => ({ Footer: () => <footer data-testid="footer" /> }))

describe("LandingDeferredSections", () => {
	it("renders landing hash targets before deferred section modules load", () => {
		render(
			<LandingDeferredSections
				isLoggedIn={false}
				homeHref="/admin"
				faq={<section id="faqs" data-testid="faq" />}
			/>
		)

		for (const id of ["how-it-works", "solutions", "security", "faqs", "demo", "contact"]) {
			expect(document.querySelectorAll(`#${id}`)).toHaveLength(1)
		}
	})

	it("renders below-hero sections in the landing order and passes through props", async () => {
		render(
			<LandingDeferredSections
				isLoggedIn
				homeHref="/dashboard"
				faq={<section id="faqs" data-testid="faq" />}
			/>
		)

		const ids = [
			"trusted",
			"ens",
			"online-enotarization",
			"problem",
			"how-it-works",
			"demo-video",
			"features",
			"security",
			"availability",
			"faq",
			"final-cta",
			"footer",
		]

		for (const id of ids) {
			expect(await screen.findByTestId(id)).toBeInTheDocument()
		}

		expect(screen.getByTestId("ens")).toHaveTextContent("true")
		expect(screen.getByTestId("final-cta")).toHaveTextContent("/dashboard")
	})
})
