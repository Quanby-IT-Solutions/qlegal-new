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

		await user.type(screen.getByLabelText(/Acknowledgment/i), "500")
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({ notarialActRates: { acknowledgment: 500 } })
	})
})

describe("EnpLegalSpecializationsCard", () => {
	it("lets the ENP pick a specialization and saves it", async () => {
		const user = userEvent.setup()
		render(<EnpLegalSpecializationsCard saved={[]} />)

		expect(screen.getByText("Legal Specializations")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Edit" }))
		await user.click(screen.getByRole("button", { name: "Corporate Law" }))
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({ legalSpecializations: ["Corporate Law"] })
	})
})
