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

		expect(screen.getByRole("heading", { name: "Frequently Asked Questions" })).toBeInTheDocument()
		expect(screen.getByRole("searchbox", { name: "Search FAQs" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "General" })).toHaveAttribute("aria-selected", "true")
		expect(screen.getByRole("button", { name: `What is ${brand.name}?` })).toBeInTheDocument()
	})

	it("switches categories and shows matching questions", async () => {
		const user = userEvent.setup()
		render(<FAQ />)

		await user.click(screen.getByRole("tab", { name: "Pricing" }))
		expect(screen.getByRole("tab", { name: "Pricing" })).toHaveAttribute("aria-selected", "true")
		expect(
			screen.getByRole("button", { name: "How much does Electronic Notarization cost?" })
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

		expect(screen.getByRole("tab", { name: "ENotarization" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		const question = screen.getByRole("button", { name: "How does eNotarization work?" })
		expect(question).toHaveAttribute("aria-expanded", "true")
		expect(document.getElementById("how-it-works-faq-entry")).toBeInTheDocument()
		expect(screen.getByText(/Upload your document/)).toBeInTheDocument()
		expect(screen.getByText(/Verify your identity and meet your ENP/)).toBeInTheDocument()
		expect(screen.getByText(/Sign, notarize, and get your secure document/)).toBeInTheDocument()
		await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())

		const structuredData = JSON.parse(
			document.querySelector('script[type="application/ld+json"]')?.textContent ?? "{}"
		) as { mainEntity: Array<{ name: string }> }
		expect(structuredData.mainEntity.some(entry => entry.name === "How does eNotarization work?")).toBe(
			true
		)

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
