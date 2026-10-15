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
			enpAppearanceMode: null,
			effectiveEnpAppearanceMode: "in_person",
			enpForcedRemote: false,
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

	it("lets the client pick only their own mode and invites guests to choose", async () => {
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.queryByLabelText("Witness appearance")).not.toBeInTheDocument()
		await userEvent.selectOptions(screen.getByLabelText("You (principal) appearance"), "remote")
		await userEvent.type(screen.getByLabelText("Witness email"), "witness@example.com")
		await userEvent.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			appointmentId: "apt_1",
			clientAppearanceMode: "remote",
			guests: [{ role: "witness", email: "witness@example.com" }],
		})
	})

	it("shows a guest who has not chosen yet as waiting", () => {
		setupData.slots[1] = {
			...setupData.slots[1]!,
			email: "witness@example.com",
			invitedAt: "2026-09-28T10:00:00.000Z",
		}
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByText("Waiting for them to choose")).toBeInTheDocument()
	})

	it("lets the ENP pick their own mode and override a guest", async () => {
		setupData = { ...setupData, viewerRole: "enp" }
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByText("Client (principal)")).toBeInTheDocument()
		expect(screen.getByText("You (notary)")).toBeInTheDocument()
		await userEvent.selectOptions(screen.getByLabelText("Your appearance"), "in_person")
		await userEvent.type(screen.getByLabelText("Witness email"), "witness@example.com")
		await userEvent.selectOptions(screen.getByLabelText("Witness appearance"), "remote")
		await userEvent.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			appointmentId: "apt_1",
			clientAppearanceMode: "in_person",
			enpAppearanceMode: "in_person",
			guests: [{ role: "witness", email: "witness@example.com", appearanceMode: "remote" }],
		})
	})

	it("tells the ENP when a REN signer forces video", () => {
		setupData = {
			...setupData,
			viewerRole: "enp",
			enpAppearanceMode: "in_person",
			effectiveEnpAppearanceMode: "remote",
			enpForcedRemote: true,
		}
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByText(/A signer chose REN/)).toBeInTheDocument()
	})

	it("locks inputs once the session has started", () => {
		setupData = { ...setupData, editable: false }
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByLabelText("Witness email")).toBeDisabled()
		expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
	})

	it("explains the lock once the notary finished plotting", () => {
		setupData = { ...setupData, editable: false, locked: true }
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByLabelText("Witness email")).toBeDisabled()
		expect(screen.getByText(/finished plotting signatures/)).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
	})
})
