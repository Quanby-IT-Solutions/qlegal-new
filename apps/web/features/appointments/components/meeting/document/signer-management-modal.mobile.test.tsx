import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { SignerParticipant } from "./meeting-signer-types"
import { SignerManagementModal, signerWizardBackStep } from "./signer-management-modal"

/** IEN Witnesses mobile redesign: the signer wizard is a bottom sheet on phones only. */

const env = vi.hoisted(() => ({ mobile: false }))

vi.mock("@/core/hooks/use-mobile", () => ({ useIsMobile: () => env.mobile }))
vi.mock("sonner", () => ({
	toast: Object.assign(vi.fn(), {
		error: vi.fn(),
		success: vi.fn(),
		message: vi.fn(),
	}),
}))
vi.mock("@/services/orpc/client", () => ({ orpc: {} }))
vi.mock("@/features/appointments/components/meeting/invite-guest-dialog", () => ({
	InviteGuestDialog: () => null,
}))
vi.mock("@/features/appointments/components/correct-guest-invite-email-dialog", () => ({
	CorrectGuestInviteEmailDialog: () => null,
}))
vi.mock("@/features/appointments/components/correct-email-button", () => ({
	CorrectEmailButton: () => null,
}))

const ENP: SignerParticipant = {
	userId: "enp-1",
	displayName: "New Account Testing",
	email: "enptestaccount@yopmail.com",
	role: "enp",
}
const PRESIGNED: SignerParticipant = {
	userId: "qs-party:johndoe@yopmail.com",
	displayName: "John Doe",
	email: "johndoe@yopmail.com",
	role: "client",
	intendedSignerRole: "principal",
	signingStatus: "pre_signed",
	signedAt: "2026-12-01",
}
const TO_SIGN: SignerParticipant = {
	userId: "qs-party:jane@yopmail.com",
	displayName: "Jane Roe",
	email: "jane@yopmail.com",
	role: "guest_signer",
	signingStatus: "to_sign",
}

function renderModal(participants: SignerParticipant[], signerUserIds: string[]) {
	const onOpenChange = vi.fn()
	const onSignersChange = vi.fn(async () => undefined)
	const client = new QueryClient()
	render(
		<QueryClientProvider client={client}>
			<SignerManagementModal
				participants={participants}
				signerUserIds={signerUserIds}
				signerRoles={{}}
				sessionMode="in_person"
				maxSignerCount={participants.length}
				sessionSignerCap={participants.length}
				allowEnpOnly
				isOpen
				onOpenChange={onOpenChange}
				isEnp
				onSignersChange={onSignersChange}
			/>
		</QueryClientProvider>
	)
	return { onOpenChange, onSignersChange }
}

beforeEach(() => {
	env.mobile = false
})
afterEach(cleanup)

describe("signerWizardBackStep", () => {
	it("Order goes back to Select when Roles was skipped, otherwise to Roles", () => {
		const capped = { atSessionInviteCap: true, liveSignerCount: 0 }
		expect(signerWizardBackStep("order", capped)).toBe("select")
		expect(signerWizardBackStep("order", { ...capped, liveSignerCount: 1 })).toBe("roles")
		expect(signerWizardBackStep("roles", capped)).toBe("select")
		expect(signerWizardBackStep("select", capped)).toBeNull()
		expect(signerWizardBackStep("select", { ...capped, atSessionInviteCap: false })).toBe("invite")
		expect(signerWizardBackStep("invite", capped)).toBeNull()
	})
})

describe("SignerManagementModal mobile sheet", () => {
	it("Select: no description, Pre-signed box, X, and Cancel | Next on one sticky row", async () => {
		env.mobile = true
		const user = userEvent.setup()
		const { onOpenChange } = renderModal([ENP, PRESIGNED], [ENP.userId])

		const sheet = await screen.findByTestId("signer-management-sheet")
		expect(within(sheet).getByRole("heading", { name: "Select Signers" })).toBeInTheDocument()
		expect(within(sheet).queryByText(/Select who still needs to sign/)).not.toBeInTheDocument()
		expect(within(sheet).getByText("Pre-signed document")).toBeInTheDocument()
		expect(within(sheet).queryByRole("button", { name: /^Back/ })).not.toBeInTheDocument()

		const footer = within(sheet).getByTestId("signer-management-sheet-footer")
		expect(
			within(footer)
				.getAllByRole("button")
				.map(button => button.textContent)
		).toEqual(["Cancel", "Next›"])

		await user.click(within(sheet).getByRole("button", { name: "Close" }))
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it("ENP only: Next skips Roles; Order Back returns to Select; Cancel | Save saves", async () => {
		env.mobile = true
		const user = userEvent.setup()
		const { onSignersChange } = renderModal([ENP, PRESIGNED], [ENP.userId])

		const sheet = await screen.findByTestId("signer-management-sheet")
		await user.click(within(sheet).getByRole("button", { name: /Next/ }))
		expect(within(sheet).getByRole("heading", { name: "Set Signing Order" })).toBeInTheDocument()
		expect(
			within(sheet).getByText("Order determines signing sequence. The notary always signs last.")
		).toBeInTheDocument()
		expect(within(sheet).queryByRole("button", { name: "Close" })).not.toBeInTheDocument()
		const footer = within(sheet).getByTestId("signer-management-sheet-footer")
		expect(
			within(footer)
				.getAllByRole("button")
				.map(button => button.textContent)
		).toEqual(["Cancel", "Save"])

		await user.click(within(sheet).getByRole("button", { name: "Back to Select Signers" }))
		expect(within(sheet).getByRole("heading", { name: "Select Signers" })).toBeInTheDocument()

		await user.click(within(sheet).getByRole("button", { name: /Next/ }))
		await user.click(within(footer).getByRole("button", { name: "Save" }))
		expect(onSignersChange).toHaveBeenCalledWith([ENP.userId], { [ENP.userId]: "principal" }, {})
	})

	it("with a live signer: Select → Confirm Roles → Order, and Order Back returns to Roles", async () => {
		env.mobile = true
		const user = userEvent.setup()
		renderModal([ENP, TO_SIGN, PRESIGNED], [ENP.userId, TO_SIGN.userId])

		const sheet = await screen.findByTestId("signer-management-sheet")
		await user.click(within(sheet).getByRole("button", { name: /Next/ }))
		expect(within(sheet).getByRole("heading", { name: "Confirm Roles" })).toBeInTheDocument()
		const footer = within(sheet).getByTestId("signer-management-sheet-footer")
		expect(
			within(footer)
				.getAllByRole("button")
				.map(button => button.textContent)
		).toEqual(["Cancel", "Next›"])
		expect(
			within(sheet).getByRole("button", { name: "Back to Select Signers" })
		).toBeInTheDocument()

		await user.click(within(footer).getByRole("button", { name: /Next/ }))
		expect(within(sheet).getByRole("heading", { name: "Set Signing Order" })).toBeInTheDocument()
		await user.click(within(sheet).getByRole("button", { name: "Back to Confirm Roles" }))
		expect(within(sheet).getByRole("heading", { name: "Confirm Roles" })).toBeInTheDocument()
	})
})

describe("SignerManagementModal desktop dialog", () => {
	it("keeps the dialog, its description and the Cancel / Next footer", async () => {
		env.mobile = false
		renderModal([ENP, PRESIGNED], [ENP.userId])

		const dialog = await screen.findByRole("dialog")
		expect(screen.queryByTestId("signer-management-sheet")).not.toBeInTheDocument()
		expect(screen.queryByTestId("signer-management-sheet-footer")).not.toBeInTheDocument()
		expect(within(dialog).getByText(/Select who still needs to sign/)).toBeInTheDocument()
		expect(within(dialog).getByText("Pre-signed document")).toBeInTheDocument()
		expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument()
		expect(within(dialog).getByRole("button", { name: /Next/ })).toBeInTheDocument()
	})
})
