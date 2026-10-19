import { render, screen } from "@testing-library/react"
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
