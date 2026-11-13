import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { brand } from "@/core/brand/brand"

import { FAQ } from "./faq"

vi.mock("motion/react", async importOriginal => {
	const actual = await importOriginal<typeof import("motion/react")>()
	return { ...actual, useReducedMotion: () => true }
})

describe("FAQ", () => {
	it("renders category tabs and the default General Information questions", () => {
		render(<FAQ />)

		expect(screen.getByRole("heading", { name: "How it Works" })).toBeInTheDocument()
		expect(screen.getByRole("searchbox", { name: "Search FAQs" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "General" })).toHaveAttribute("aria-selected", "true")
		expect(screen.getByRole("button", { name: `What is ${brand.name}?` })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "inquiries@notario.ph" })).toHaveAttribute(
			"href",
			"mailto:inquiries@notario.ph"
		)
		expect(screen.getByRole("link", { name: "Talk to Sales" })).toHaveAttribute(
			"href",
			"/talk-to-sales"
		)
	})

	it("switches categories and shows matching questions", async () => {
		const user = userEvent.setup()
		render(<FAQ />)

		await user.click(screen.getByRole("tab", { name: "Pricing" }))
		expect(screen.getByRole("tab", { name: "Pricing" })).toHaveAttribute("aria-selected", "true")
		expect(
			screen.getByRole("button", { name: "How much does electronic notarization cost?" })
		).toBeInTheDocument()
	})

	it("opens the How It Works FAQ from its navbar hash and includes it in structured data", async () => {
		const scrollIntoView = vi.fn()
		window.history.replaceState(null, "", "/#how-it-works-faq")
		Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
			configurable: true,
			value: scrollIntoView,
		})

		render(<FAQ />)

		expect(screen.getByRole("tab", { name: "eNotarization" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		const question = screen.getByRole("button", { name: "How does eNotarization work?" })
		expect(question).toHaveAttribute("aria-expanded", "true")
		expect(document.getElementById("how-it-works-faq-entry")).toBeInTheDocument()
		expect(
			screen.getByText(
				"Click Book a Notary and select the schedule you would like to have the notarization done."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText(
				"Create a free account if you are new to the platform. You can message the ENP directly regarding your document needing notarization."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText(
				"Upload a document. Fill out the required information and choose remote or in-person electronic notarization. Make sure you are in the Philippines for notarization, unless the notarization is at a Philippine embassy or consulate."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText(
				"Pay and join the notarization session you scheduled. Sign and get your document notarized."
			)
		).toBeInTheDocument()
		await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())

		const structuredData = JSON.parse(
			document.querySelector('script[type="application/ld+json"]')?.textContent ?? "{}"
		) as { mainEntity: Array<{ name: string }> }
		expect(
			structuredData.mainEntity.some(entry => entry.name === "How does eNotarization work?")
		).toBe(true)

		window.history.replaceState(null, "", "/")
	})

	it("filters questions with the search bar", async () => {
		const user = userEvent.setup()
		render(<FAQ />)

		await user.type(screen.getByRole("searchbox", { name: "Search FAQs" }), "24/7")
		expect(
			screen.getByRole("button", { name: `Is ${brand.name} available 24/7?` })
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: `What is ${brand.name}?` })).not.toBeInTheDocument()
	})
})
