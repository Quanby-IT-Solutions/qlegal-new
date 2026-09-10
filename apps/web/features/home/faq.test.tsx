import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { FAQ } from "./faq"

describe("FAQ", () => {
	it("renders NotarioPH enrollment FAQ heading and category tabs", () => {
		const { container } = render(<FAQ />)

		expect(container.querySelector(".max-w-3xl")).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: "Applicant-ENP enrollment questions" })
		).toBeInTheDocument()

		for (const category of ["Enrollment", "Fees", "Account", "Commission", "Policies"]) {
			expect(screen.getByRole("tab", { name: category })).toBeInTheDocument()
		}

		expect(screen.getByRole("tab", { name: "Enrollment" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		expect(
			screen.getByRole("button", { name: "How do I enroll with NotarioPH as an applicant-ENP?" })
		).toBeInTheDocument()
	})

	it("switches categories and keeps search results scoped to matching questions", async () => {
		const user = userEvent.setup()
		render(<FAQ />)

		await user.click(screen.getByRole("tab", { name: "Fees" }))
		expect(screen.getByRole("tab", { name: "Fees" })).toHaveAttribute("aria-selected", "true")
		expect(
			screen.getByRole("button", {
				name: "How much does NotarioPH charge per electronic notarial transaction?",
			})
		).toBeVisible()

		await user.type(screen.getByRole("searchbox", { name: "Search FAQs" }), "trial")
		expect(screen.getByText(/result/i)).toBeInTheDocument()
		expect(
			screen.getByRole("button", { name: "Can I request a NotarioPH trial account?" })
		).toBeVisible()
	})
})
