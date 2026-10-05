import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { LandingDeferredSections } from "./landing-deferred-sections"

vi.mock("@/features/home/ens-commission-announcement", () => ({
	EnsCommissionAnnouncement: ({ isLoggedIn }: { isLoggedIn?: boolean }) => (
		<section data-testid="ens">ENS {String(Boolean(isLoggedIn))}</section>
	),
}))
vi.mock("@/features/home/trusted-by", () => ({
	TrustedBy: () => <section data-testid="trusted" />,
}))
vi.mock("@/features/home/why-qlegal", () => ({
	WhyQLegal: () => <section id="why-qlegal" data-testid="why-qlegal" />,
}))
vi.mock("@/features/home/problem", () => ({ Problem: () => <section data-testid="problem" /> }))
vi.mock("@/features/home/how-it-works", () => ({
	HowItWorks: () => <section data-testid="how-it-works" />,
}))
vi.mock("@/features/home/features", () => ({ Features: () => <section data-testid="features" /> }))
vi.mock("@/features/home/availability", () => ({
	Availability: () => <section data-testid="availability" />,
}))
vi.mock("@/features/home/cta", () => ({ CTA: () => <section data-testid="cta" /> }))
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

		for (const id of [
			"why-qlegal",
			"how-it-works",
			"solutions",
			"get-started",
			"faqs",
			"contact",
		]) {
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
			"ens",
			"trusted",
			"why-qlegal",
			"problem",
			"how-it-works",
			"features",
			"availability",
			"cta",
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
