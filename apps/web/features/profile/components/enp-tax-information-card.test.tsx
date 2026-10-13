import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnpTaxInformationCard } from "./enp-tax-information-card"

const mutateAsync = vi.fn()

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useUpdateAuthProfileMutation: () => ({ mutateAsync, isPending: false }),
}))

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}))

beforeEach(() => {
	mutateAsync.mockReset()
	mutateAsync.mockResolvedValue({})
})

describe("EnpTaxInformationCard", () => {
	it("shows Non-VAT and a missing TIN by default", () => {
		render(<EnpTaxInformationCard savedVatRegistrationType="non_vat" savedTin={null} />)

		expect(screen.getByText("Tax information")).toBeInTheDocument()
		expect(screen.getByText("Non-VAT")).toBeInTheDocument()
		expect(screen.getByText("Not set")).toBeInTheDocument()
	})

	it("saves VAT status and TIN", async () => {
		const user = userEvent.setup()
		render(<EnpTaxInformationCard savedVatRegistrationType="non_vat" savedTin={null} />)

		await user.click(screen.getByRole("button", { name: "Edit" }))
		await user.click(screen.getByRole("radio", { name: "VAT" }))
		await user.type(screen.getByLabelText("TIN"), "123456789000")
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({ vatRegistrationType: "vat", tin: "123456789000" })
	})

	it("rejects a TIN that is not 9 or 12 digits", async () => {
		const user = userEvent.setup()
		render(<EnpTaxInformationCard savedVatRegistrationType="non_vat" savedTin={null} />)

		await user.click(screen.getByRole("button", { name: "Edit" }))
		await user.type(screen.getByLabelText("TIN"), "12345")
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).not.toHaveBeenCalled()
	})
})
