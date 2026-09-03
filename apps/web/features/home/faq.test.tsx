import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { FAQ } from "./faq"

describe("FAQ", () => {
	it("uses the pricing-card width and prominent section headings", () => {
		const { container } = render(<FAQ />)

		expect(container.querySelector(".max-w-6xl")).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "General & Account" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "General & Account" })).toHaveClass(
			"text-primary",
			"text-xl",
			"sm:text-2xl",
			"font-bold"
		)
	})

	it("renders six initially collapsed section accordions", () => {
		render(<FAQ />)

		for (const section of [
			"General & Account",
			"Electronic Notarization",
			"Security & Compliance",
			"Fees & Payments",
			"For Electronic Notaries Public (ENPs)",
			"For Businesses & Organizations",
		]) {
			expect(screen.getByRole("button", { name: section })).toHaveAttribute(
				"aria-expanded",
				"false"
			)
		}

		expect(screen.queryByRole("button", { name: "What is QLegal?" })).not.toBeInTheDocument()
		expect(
			screen.queryByText(/QLegal is a Supreme Court-accredited Electronic Notarization Facility/)
		).not.toBeInTheDocument()
	})

	it("keeps one section open at a time and one question open within it", async () => {
		const user = userEvent.setup()
		render(<FAQ />)

		const generalSection = screen.getByRole("button", { name: "General & Account" })
		const notarizationSection = screen.getByRole("button", { name: "Electronic Notarization" })

		await user.click(generalSection)
		expect(generalSection).toHaveAttribute("aria-expanded", "true")

		const firstQuestion = screen.getByRole("button", { name: "What is QLegal?" })
		const secondQuestion = screen.getByRole("button", { name: "Who can use QLegal?" })

		await user.click(firstQuestion)
		expect(firstQuestion).toHaveAttribute("aria-expanded", "true")
		expect(
			screen.getByText(/QLegal is a Supreme Court-accredited Electronic Notarization Facility/)
		).toBeVisible()

		await user.click(secondQuestion)
		expect(firstQuestion).toHaveAttribute("aria-expanded", "false")
		expect(secondQuestion).toHaveAttribute("aria-expanded", "true")

		await user.click(notarizationSection)
		expect(generalSection).toHaveAttribute("aria-expanded", "false")
		expect(notarizationSection).toHaveAttribute("aria-expanded", "true")
		expect(screen.queryByRole("button", { name: "What is QLegal?" })).not.toBeInTheDocument()
		expect(
			screen.getByRole("button", { name: "What is electronic notarization?" })
		).toHaveAttribute("aria-expanded", "false")
	})

	it("preserves the supplied ENP application answer exactly", async () => {
		const user = userEvent.setup()
		render(<FAQ />)

		await user.click(screen.getByRole("button", { name: "For Electronic Notaries Public (ENPs)" }))
		await user.click(
			screen.getByRole("button", { name: "How do I apply as an Electronic Notary Public (ENP)?" })
		)
		expect(
			screen.getByText(
				"Refund eligibility is determined by the cancellation reason, transaction status, Electronic Notary Public (ENP) policies, and governing QLegal terms. Approved refunds are processed in strict accordance with the prevailing refund policy. Please note that consumed Qredits are entirely non-refundable."
			)
		).toBeVisible()
	})

	it("automatically expands every matching section during search", async () => {
		const user = userEvent.setup()
		render(<FAQ />)

		await user.type(screen.getByRole("searchbox", { name: "Search FAQs" }), "secure")

		const results = screen.getByRole("region", { name: "Search results" })
		expect(within(results).getByRole("button", { name: "General & Account" })).toHaveAttribute(
			"aria-expanded",
			"true"
		)
		expect(within(results).getByRole("button", { name: "Security & Compliance" })).toHaveAttribute(
			"aria-expanded",
			"true"
		)
		expect(
			within(results).getByRole("button", {
				name: "How does QLegal verify my identity?",
			})
		).toBeInTheDocument()
	})
})
