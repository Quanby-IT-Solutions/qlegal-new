import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { HybridSignerSetup } from "@repo/contracts"

import { HybridSignerSetupCard } from "./hybrid-signer-setup-card"

const mutateAsync = vi.fn()
let setupData: HybridSignerSetup

vi.mock("@/features/appointments/api/session-guest.hooks", () => ({
	useHybridSignerSetupQuery: () => ({ data: setupData, isPending: false, isError: false }),
	useSaveHybridSignerSetupMutation: () => ({ mutateAsync, isPending: false }),
}))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("HybridSignerSetupCard", () => {
	beforeEach(() => {
		mutateAsync.mockReset()
		mutateAsync.mockResolvedValue(undefined)
		setupData = {
			appointmentId: "apt_1",
			editable: true,
			viewerRole: "client",
			slots: [
				{
					role: "principal",
					isBookingClient: true,
					email: null,
					appearanceMode: "in_person",
					invitedAt: null,
				},
				{
					role: "witness",
					isBookingClient: false,
					email: null,
					appearanceMode: null,
					invitedAt: null,
				},
			],
		}
	})

	it("saves IEN/REN choices and only sends guests with an email", async () => {
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		await userEvent.type(screen.getByLabelText("Witness email"), "witness@example.com")
		await userEvent.selectOptions(screen.getByLabelText("Witness appearance"), "remote")
		await userEvent.click(screen.getByRole("button", { name: "Save and send links" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			appointmentId: "apt_1",
			clientAppearanceMode: "in_person",
			guests: [{ role: "witness", email: "witness@example.com", appearanceMode: "remote" }],
		})
	})

	it("locks inputs once the session has started", () => {
		setupData = { ...setupData, editable: false }
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByLabelText("Witness email")).toBeDisabled()
		expect(screen.queryByRole("button", { name: "Save and send links" })).not.toBeInTheDocument()
	})
})
