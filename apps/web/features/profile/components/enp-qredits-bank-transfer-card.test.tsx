import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { EnpQreditsBankTransferCard } from "./enp-qredits-bank-transfer-card"

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}))

describe("EnpQreditsBankTransferCard", () => {
	it("shows the Quanby Landbank account details", () => {
		render(<EnpQreditsBankTransferCard />)

		expect(screen.getByText("QUANBY SOLUTIONS INC")).toBeInTheDocument()
		expect(screen.getByText("6272-1130-23")).toBeInTheDocument()
		expect(screen.getByText("Landbank Rotonda Branch")).toBeInTheDocument()
		expect(screen.queryByText("012748005712")).not.toBeInTheDocument()
		expect(screen.queryByText("00-024-001990-8")).not.toBeInTheDocument()
	})

	it("copies the account number", async () => {
		const user = userEvent.setup()
		const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue()
		render(<EnpQreditsBankTransferCard />)

		await user.click(screen.getByRole("button", { name: "Copy Account No." }))

		expect(writeText).toHaveBeenCalledWith("6272-1130-23")
	})
})
