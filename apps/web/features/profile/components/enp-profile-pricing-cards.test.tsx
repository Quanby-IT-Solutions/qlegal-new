import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnpLegalSpecializationsCard } from "./enp-legal-specializations-card"
import { EnpNotarialActRatesCard } from "./enp-notarial-act-rates-card"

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

describe("EnpNotarialActRatesCard", () => {
	it("shows saved rates", () => {
		render(<EnpNotarialActRatesCard saved={{ jurat: 300 }} offeredActs={[]} />)

		expect(screen.getByText("Notarial act rates")).toBeInTheDocument()
		expect(screen.getByText("₱300")).toBeInTheDocument()
	})

	it("lets the ENP set a fee per offered act and saves it", async () => {
		const user = userEvent.setup()
		render(<EnpNotarialActRatesCard saved={{}} offeredActs={["acknowledgment", "jurat"]} />)

		await user.click(screen.getByRole("button", { name: "Edit" }))
		expect(screen.queryByLabelText(/Copy certification/i)).not.toBeInTheDocument()
		expect(screen.getByLabelText(/Signature Witnessing/i)).toBeInTheDocument()

		await user.type(screen.getByLabelText(/Acknowledgment/i), "500")
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({ notarialActRates: { acknowledgment: 500 } })
	})
})

describe("EnpLegalSpecializationsCard", () => {
	it("lets the ENP pick a specialization and saves it", async () => {
		const user = userEvent.setup()
		render(<EnpLegalSpecializationsCard saved={[]} />)

		expect(screen.getByText("Area of Practice")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Edit" }))
		// The same grouped field a client picks when describing their concern.
		await user.click(screen.getByRole("button", { name: "Corporate & Commercial Law" }))
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			legalSpecializations: ["Corporate & Commercial Law"],
		})
	})

	/**
	 * Lawyers who ticked the old sixteen still have those values. They are no longer offered,
	 * but they must keep showing as the lawyer's own entries — otherwise saving the card once
	 * would quietly wipe a profile's practice areas.
	 */
	it("keeps a specialization saved before the list changed", async () => {
		const user = userEvent.setup()
		render(<EnpLegalSpecializationsCard saved={["Property & Real Estate Law"]} />)

		await user.click(screen.getByRole("button", { name: "Edit" }))
		expect(screen.getByRole("button", { name: "Property & Real Estate Law" })).toHaveAttribute(
			"aria-pressed",
			"true"
		)

		await user.click(screen.getByRole("button", { name: "Criminal Law" }))
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			legalSpecializations: ["Property & Real Estate Law", "Criminal Law"],
		})
	})
})
