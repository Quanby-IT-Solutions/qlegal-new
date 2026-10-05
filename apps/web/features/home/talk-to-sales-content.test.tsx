import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { TalkToSalesAsideMessage, TalkToSalesHeaderLogo } from "./talk-to-sales-content"

describe("TalkToSalesAsideMessage", () => {
	it("uses the QLegal name in the enterprise notarization message", () => {
		render(<TalkToSalesAsideMessage />)

		const qlegalName = screen.getByText("QLegal")
		expect(qlegalName.tagName).toBe("STRONG")
		expect(qlegalName).toHaveClass("font-bold")
		expect(qlegalName.parentElement).toHaveTextContent(
			"Talk with QLegal about enterprise notarization, ENP workflows, and secure integrations for your organization."
		)
	})
})

describe("TalkToSalesHeaderLogo", () => {
	it("uses QLegal branding instead of NotarioPH", () => {
		render(<TalkToSalesHeaderLogo />)

		expect(screen.getByRole("link", { name: /QLegal/i })).toHaveAttribute("href", "/")
		expect(screen.queryByText("NotarioPH")).not.toBeInTheDocument()
	})
})
