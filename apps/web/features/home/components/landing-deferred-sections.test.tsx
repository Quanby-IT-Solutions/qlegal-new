import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { LandingDeferredSections } from "./landing-deferred-sections"

vi.mock("@/features/home/help-paths", () => ({
	HelpPaths: () => <section data-testid="help-paths" id="help-paths" />,
}))
vi.mock("@/features/home/services-grid", () => ({
	ServicesGrid: () => <section data-testid="services" id="services" />,
}))
vi.mock("@/features/home/how-it-works", () => ({
	HowItWorks: () => <section data-testid="how-it-works" id="how-it-works" />,
}))
vi.mock("@/features/home/for-businesses", () => ({
	ForBusinesses: () => <section data-testid="for-businesses" id="for-businesses" />,
}))
vi.mock("@/features/home/notarize-options", () => ({
	NotarizeOptions: () => <section data-testid="notarize-options" id="notarize-options" />,
}))
vi.mock("@/features/home/network-section", () => ({
	NetworkSection: () => <section data-testid="network" id="network" />,
}))
vi.mock("@/features/home/trusted-by", () => ({
	TrustedBy: () => <section data-testid="partners" id="partners" />,
}))
vi.mock("@/features/home/enp-practice", () => ({
	EnpPractice: () => <section data-testid="enp-practice" id="enp-practice" />,
}))
vi.mock("@/features/home/footer", () => ({ Footer: () => <footer data-testid="footer" id="contact" /> }))

describe("LandingDeferredSections", () => {
	it("renders landing hash targets", () => {
		render(
			<LandingDeferredSections
				isLoggedIn={false}
				homeHref="/admin"
				faq={<section id="faqs" data-testid="faq" />}
			/>
		)

		for (const id of [
			"services",
			"how-it-works",
			"for-businesses",
			"network",
			"partners",
			"enp-practice",
			"faqs",
			"contact",
		]) {
			expect(document.querySelectorAll(`#${id}`)).toHaveLength(1)
		}
	})

	it("renders below-hero sections in the landing wireframe order", () => {
		render(
			<LandingDeferredSections
				isLoggedIn
				homeHref="/dashboard"
				faq={<section id="faqs" data-testid="faq" />}
			/>
		)

		const ids = [
			"help-paths",
			"services",
			"how-it-works",
			"for-businesses",
			"notarize-options",
			"network",
			"partners",
			"enp-practice",
			"faq",
			"footer",
		]
		const nodes = ids.map(id => screen.getByTestId(id))
		for (let i = 0; i < nodes.length - 1; i++) {
			expect(
				nodes[i].compareDocumentPosition(nodes[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING
			).toBeTruthy()
		}
	})
})
