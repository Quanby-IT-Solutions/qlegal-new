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
			locked: false,
			viewerRole: "client",
			reviewManaged: false,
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

	it("lets the client change only their own mode and never invite guests", async () => {
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.queryByLabelText("Witness 1 email")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Witness 1 appearance")).not.toBeInTheDocument()
		expect(screen.getByText("Your notary invites this signer.")).toBeInTheDocument()
		await userEvent.selectOptions(screen.getByLabelText("You (principal) appearance"), "remote")
		await userEvent.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			appointmentId: "apt_1",
			clientAppearanceMode: "remote",
			guests: [],
		})
	})

	it("shows a guest without a mode as waiting for the notary", () => {
		setupData.slots[1] = {
			...setupData.slots[1]!,
			email: "witness@example.com",
			invitedAt: "2026-09-28T10:00:00.000Z",
		}
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByText(/Waiting for your notary to choose IEN or REN/)).toBeInTheDocument()
	})

	it("lets the ENP set each guest's mode and never offers an ENP mode", async () => {
		setupData = { ...setupData, viewerRole: "enp" }
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByText("Client (principal)")).toBeInTheDocument()
		expect(screen.getByText("You (notary)")).toBeInTheDocument()
		expect(screen.queryByLabelText("Your appearance")).not.toBeInTheDocument()
		await userEvent.type(screen.getByLabelText("Witness 1 email"), "witness@example.com")
		await userEvent.selectOptions(screen.getByLabelText("Witness 1 appearance"), "remote")
		await userEvent.click(screen.getByRole("button", { name: "Save" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			appointmentId: "apt_1",
			clientAppearanceMode: "in_person",
			guests: [{ role: "witness", email: "witness@example.com", appearanceMode: "remote" }],
		})
	})

	it("blocks the ENP from saving until every invited signer has IEN or REN", async () => {
		setupData = { ...setupData, viewerRole: "enp" }
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		await userEvent.type(screen.getByLabelText("Witness 1 email"), "witness@example.com")
		expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
		expect(
			screen.getByText(/can't start the meeting until each one has a mode/)
		).toBeInTheDocument()

		await userEvent.selectOptions(screen.getByLabelText("Witness 1 appearance"), "in_person")
		expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
	})

	it("tells the ENP they always join by video", () => {
		setupData = { ...setupData, viewerRole: "enp" }
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByText(/You always run the video meeting \(REN\)/)).toBeInTheDocument()
	})

	it("labels guests Hybrid - IEN or Hybrid - REN once the notary sets their mode", () => {
		setupData.slots[1] = {
			...setupData.slots[1]!,
			email: "witness@example.com",
			appearanceMode: "in_person",
			invitedAt: "2026-09-28T10:00:00.000Z",
		}
		const { rerender } = render(
			<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />
		)
		expect(screen.getByText(/Hybrid - IEN/)).toBeInTheDocument()

		setupData.slots[1] = { ...setupData.slots[1]!, appearanceMode: "remote" }
		rerender(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)
		expect(screen.getByText(/Hybrid - REN/)).toBeInTheDocument()
	})

	it("locks inputs once the session has started", () => {
		setupData = { ...setupData, viewerRole: "enp", editable: false }
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByLabelText("Witness 1 email")).toBeDisabled()
		expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
	})

	describe("when participants were set on the quote (review-managed)", () => {
		beforeEach(() => {
			setupData = {
				...setupData,
				reviewManaged: true,
				slots: [
					setupData.slots[0]!,
					{
						role: "witness",
						isBookingClient: false,
						email: "ren@example.com",
						appearanceMode: "remote",
						invitedAt: "2026-09-28T10:00:00.000Z",
					},
					{
						role: "principal",
						isBookingClient: false,
						email: "ien@example.com",
						appearanceMode: "in_person",
						invitedAt: "2026-09-28T10:00:00.000Z",
					},
				],
			}
		})

		it("shows the ENP read-only participant rows with Hybrid - REN / IEN badges", () => {
			setupData = { ...setupData, viewerRole: "enp" }
			render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

			expect(screen.queryByLabelText("Witness 1 email")).not.toBeInTheDocument()
			expect(screen.queryByLabelText("Principal 1 email")).not.toBeInTheDocument()
			expect(screen.queryByLabelText("Witness 1 appearance")).not.toBeInTheDocument()
			expect(screen.queryByLabelText("Principal 1 appearance")).not.toBeInTheDocument()
			expect(screen.queryAllByRole("textbox")).toHaveLength(0)
			expect(screen.getByText("ren@example.com")).toBeInTheDocument()
			expect(screen.getByText("ien@example.com")).toBeInTheDocument()
			expect(screen.getByText(/Hybrid - REN · meeting link sent/)).toBeInTheDocument()
			expect(
				screen.getByText(/Hybrid - IEN · signing link sent when plotting is done/)
			).toBeInTheDocument()
			expect(
				screen.getByText(/Participants were set on the quote and are locked after payment/)
			).toBeInTheDocument()
		})

		it("keeps the ENP's override of the booking client's mode and sends no guests", async () => {
			setupData = { ...setupData, viewerRole: "enp" }
			render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

			await userEvent.selectOptions(
				screen.getByLabelText("Client (principal) appearance"),
				"remote"
			)
			await userEvent.click(screen.getByRole("button", { name: "Save" }))

			expect(mutateAsync).toHaveBeenCalledWith({
				appointmentId: "apt_1",
				clientAppearanceMode: "remote",
				guests: [],
			})
		})

		it("lets the client change only their own mode and sends guests: []", async () => {
			render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

			expect(screen.queryByLabelText("Witness 1 appearance")).not.toBeInTheDocument()
			expect(
				screen.getByText(/Your own mode can change until the notary finishes plotting/)
			).toBeInTheDocument()
			await userEvent.selectOptions(screen.getByLabelText("You (principal) appearance"), "remote")
			await userEvent.click(screen.getByRole("button", { name: "Save" }))

			expect(mutateAsync).toHaveBeenCalledWith({
				appointmentId: "apt_1",
				clientAppearanceMode: "remote",
				guests: [],
			})
		})
	})

	it("shows the upload-form name and email before the notary invites the signer", () => {
		setupData = {
			...setupData,
			viewerRole: "enp",
			slots: [
				setupData.slots[0]!,
				{
					role: "principal",
					isBookingClient: false,
					email: "principal2@qlegal.local",
					appearanceMode: null,
					invitedAt: null,
					name: "Ana Reyes",
					principalCapacity: "representative",
				},
			],
		}
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByText("Ana Reyes · Representative")).toBeInTheDocument()
		expect(screen.getByDisplayValue("principal2@qlegal.local")).toBeInTheDocument()
		expect(screen.getByText("Set IEN or REN to send their link")).toBeInTheDocument()
	})

	it("shows a client the signer named at upload before a link is sent", () => {
		setupData.slots[1] = {
			...setupData.slots[1]!,
			role: "principal",
			email: "principal2@qlegal.local",
			name: "Ana Reyes",
		}
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByText("Ana Reyes")).toBeInTheDocument()
		expect(screen.getByText("Named at upload: principal2@qlegal.local")).toBeInTheDocument()
	})

	it("prefills the IEN/REN dropdown from the upload choice before a link is sent", () => {
		setupData = {
			...setupData,
			viewerRole: "enp",
			slots: [
				setupData.slots[0]!,
				{
					role: "principal",
					isBookingClient: false,
					email: "principal2@qlegal.local",
					appearanceMode: "in_person",
					invitedAt: null,
					name: "Ana Reyes",
					principalCapacity: "individual",
				},
			],
		}
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByLabelText("Principal 1 appearance")).toHaveValue("in_person")
		expect(
			screen.getByText("IEN chosen at upload. Save to confirm and send their link.")
		).toBeInTheDocument()
		expect(screen.queryByText(/meeting link sent/)).not.toBeInTheDocument()
	})


	it("shows every additional signer with numbered labels, upload emails, and IEN/REN, and omits pre-signed guests from Save", async () => {
		setupData = {
			...setupData,
			viewerRole: "enp",
			slots: [
				{
					role: "principal",
					isBookingClient: true,
					email: null,
					appearanceMode: "in_person",
					invitedAt: null,
				},
				{
					role: "principal",
					isBookingClient: false,
					email: "p2@qlegal.local",
					appearanceMode: "in_person",
					invitedAt: null,
					name: "Ana Reyes",
				},
				{
					role: "principal",
					isBookingClient: false,
					email: "p3@qlegal.local",
					appearanceMode: "remote",
					invitedAt: null,
					name: "Ben Cruz",
				},
				{
					role: "witness",
					isBookingClient: false,
					email: "w1@qlegal.local",
					appearanceMode: "in_person",
					invitedAt: null,
					name: "Cara Lim",
				},
				{
					role: "witness",
					isBookingClient: false,
					email: "w2@qlegal.local",
					appearanceMode: "remote",
					invitedAt: null,
					name: "Dan Ong",
				},
				{
					role: "principal",
					isBookingClient: false,
					email: "signed@qlegal.local",
					appearanceMode: "in_person",
					invitedAt: null,
					name: "Eva Signed",
					signingStatus: "pre_signed",
					attendsSession: false,
				},
			],
		}
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByText("Principal 1")).toBeInTheDocument()
		expect(screen.getByText("Ana Reyes")).toBeInTheDocument()
		expect(screen.getByLabelText("Principal 1 appearance")).toHaveValue("in_person")
		expect(screen.getByDisplayValue("p2@qlegal.local")).toBeInTheDocument()
		expect(screen.getByText("Principal 2")).toBeInTheDocument()
		expect(screen.getByText("Ben Cruz")).toBeInTheDocument()
		expect(screen.getByLabelText("Principal 2 appearance")).toHaveValue("remote")
		expect(screen.getByText("Witness 1")).toBeInTheDocument()
		expect(screen.getByText("Cara Lim")).toBeInTheDocument()
		expect(screen.getByLabelText("Witness 1 appearance")).toHaveValue("in_person")
		expect(screen.getByText("Witness 2")).toBeInTheDocument()
		expect(screen.getByText("Dan Ong")).toBeInTheDocument()
		expect(screen.getByLabelText("Witness 2 appearance")).toHaveValue("remote")
		expect(screen.getByText("Principal 3")).toBeInTheDocument()
		expect(screen.getByText("Eva Signed")).toBeInTheDocument()
		expect(screen.getByText("Pre-signed")).toBeInTheDocument()
		expect(screen.getByText(/Already signed — no session invite needed: signed@qlegal.local/)).toBeInTheDocument()
		expect(screen.queryByLabelText("Principal 3 appearance")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()

		await userEvent.click(screen.getByRole("button", { name: "Save" }))
		expect(mutateAsync).toHaveBeenCalledWith({
			appointmentId: "apt_1",
			clientAppearanceMode: "in_person",
			guests: [
				{ role: "principal", email: "p2@qlegal.local", appearanceMode: "in_person" },
				{ role: "principal", email: "p3@qlegal.local", appearanceMode: "remote" },
				{ role: "witness", email: "w1@qlegal.local", appearanceMode: "in_person" },
				{ role: "witness", email: "w2@qlegal.local", appearanceMode: "remote" },
			],
		})
	})

	it("explains the lock once the notary finished plotting", () => {
		setupData = { ...setupData, viewerRole: "enp", editable: false, locked: true }
		render(<HybridSignerSetupCard appointmentId="apt_1" fallbackClientAppearance={null} />)

		expect(screen.getByLabelText("Witness 1 email")).toBeDisabled()
		expect(screen.getByText(/finished plotting signatures/)).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
	})
})
