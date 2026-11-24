import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { LandingDeferredSections } from "./landing-deferred-sections"

vi.mock("@/features/home/help-paths", () => ({
	HelpPaths: () => <section data-testid="help-paths" id="help-paths" />,
}))
vi.mock("@/features/home/services-grid", () => ({
	ServicesGrid: () => <section data-testid="services" id="services" />,
}))
vi.mock("@/features/home/components/book-enp-qr-section", () => ({
	BookEnpQrSection: () => <section data-testid="enp-booking-qr" id="enp-booking-qr" />,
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
vi.mock("@/features/home/enp-practice", () => ({
	EnpPractice: () => <section data-testid="enp-practice" id="enp-practice" />,
}))
vi.mock("@/features/home/footer", () => ({
	Footer: () => <footer data-testid="footer" id="contact" />,
}))

describe("LandingDeferredSections", () => {
	it("renders landing hash targets", () => {
		render(
			<LandingDeferredSections
				isLoggedIn={false}
				homeHref="/admin"
				faq={<section id="faqs" data-testid="faq" />}
			/>
		)

		for (const id of ["services", "for-businesses", "enp-practice", "faqs", "contact"]) {
			expect(document.querySelectorAll(`#${id}`)).toHaveLength(1)
		}
		expect(screen.queryByTestId("enp-booking-qr")).not.toBeInTheDocument()
		expect(screen.queryByTestId("network")).not.toBeInTheDocument()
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
			"for-businesses",
			"notarize-options",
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
