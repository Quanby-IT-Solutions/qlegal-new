import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EnpAvailableQreditBalance } from "./enp-available-qredit-balance"

describe("EnpAvailableQreditBalance", () => {
	it("renders a prominent balance label and amount", () => {
		render(<EnpAvailableQreditBalance availableTokens={99872} />)

		expect(screen.getByRole("status", { name: /Your balance: 99,872 Qredits/i })).toBeVisible()
		expect(screen.getByText("Your balance")).toBeVisible()
		expect(screen.getByText("99,872 Qredits")).toBeVisible()
	})

	it("shows debt and pending approval extras", () => {
		render(
			<EnpAvailableQreditBalance
				availableTokens={10}
				tokenDebt={3}
				pendingApprovalTokens={2}
			/>
		)

		expect(screen.getByText(/2 Qredits pending approval/i)).toBeVisible()
		expect(screen.getByText(/3 Qredits debt/i)).toBeVisible()
	})

	it("uses insufficient styling when the quote may exceed the wallet", () => {
		const { container } = render(
			<EnpAvailableQreditBalance availableTokens={1} insufficient />
		)

		expect(container.firstChild).toHaveClass("bg-destructive/10")
		expect(screen.getByText("1 Qredit")).toHaveClass("text-destructive")
	})
})
