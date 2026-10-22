import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnpServicesProvidedCard } from "./enp-services-provided-card"

const mutateAsync = vi.fn()

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useUpdateAuthProfileMutation: () => ({ mutateAsync, isPending: false }),
}))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

beforeEach(() => {
	mutateAsync.mockReset()
	mutateAsync.mockResolvedValue({})
})

describe("the services an ENP says they provide", () => {
	/**
	 * It used to be inferred — a commission meant notarization, enterprise tier meant
	 * consultations — so a notary who did not want consultation bookings had no way to say
	 * so. An empty profile says "not set", not "none".
	 */
	it("offers the two services and saves what is ticked", async () => {
		const user = userEvent.setup()
		render(<EnpServicesProvidedCard saved={[]} />)

		expect(screen.getByText("Not set yet. Click Edit to choose what you offer.")).toBeVisible()

		await user.click(screen.getByRole("button", { name: "Edit" }))
		await user.click(screen.getByRole("checkbox", { name: "Electronic Notarization" }))
		await user.click(screen.getByRole("checkbox", { name: "Online Consultation" }))
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			servicesProvided: ["notarization", "consultation"],
		})
	})

	it("shows what was saved, and lets one be dropped", async () => {
		const user = userEvent.setup()
		render(<EnpServicesProvidedCard saved={["notarization", "consultation"]} />)

		expect(screen.getByText("Electronic Notarization")).toBeVisible()
		expect(screen.getByText("Online Consultation")).toBeVisible()

		await user.click(screen.getByRole("button", { name: "Edit" }))
		await user.click(screen.getByRole("checkbox", { name: "Online Consultation" }))
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({ servicesProvided: ["notarization"] })
	})
})
