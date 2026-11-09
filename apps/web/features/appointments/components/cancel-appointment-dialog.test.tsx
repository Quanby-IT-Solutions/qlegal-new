import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { confirmedScheduleConflictReason } from "@repo/contracts"

import { CancelAppointmentDialog } from "./cancel-appointment-dialog"

async function selectReason(label: string) {
	const user = userEvent.setup()
	await user.click(screen.getByRole("combobox"))
	await user.click(await screen.findByRole("option", { name: label }))
	return user
}

describe("CancelAppointmentDialog", () => {
	it("keeps Confirm Cancellation disabled until a reason is selected", () => {
		render(
			<CancelAppointmentDialog open onOpenChange={() => {}} actor="client" onConfirm={() => {}} />
		)
		expect(screen.getByRole("button", { name: "Confirm Cancellation" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Go Back" })).toBeEnabled()
	})

	it("requires Other explanation before confirm", async () => {
		const onConfirm = vi.fn()
		render(
			<CancelAppointmentDialog open onOpenChange={() => {}} actor="client" onConfirm={onConfirm} />
		)
		await selectReason("Other")
		expect(screen.getByRole("button", { name: "Confirm Cancellation" })).toBeDisabled()
		await userEvent.type(screen.getByLabelText("Explain the reason"), "  Flight delayed  ")
		expect(screen.getByRole("button", { name: "Confirm Cancellation" })).toBeEnabled()
		await userEvent.click(screen.getByRole("button", { name: "Confirm Cancellation" }))
		await waitFor(() =>
			expect(onConfirm).toHaveBeenCalledWith({
				reason: "Flight delayed",
				reasonCode: "other",
			})
		)
	})

	it("submits actor-specific Conflict of Time / Schedule text for ENP", async () => {
		const onConfirm = vi.fn()
		render(
			<CancelAppointmentDialog open onOpenChange={() => {}} actor="enp" onConfirm={onConfirm} />
		)
		await selectReason("Conflict of Time / Schedule")
		expect(screen.getByText("You are unavailable at the scheduled time.")).toBeVisible()
		await userEvent.click(screen.getByRole("button", { name: "Confirm Cancellation" }))
		await waitFor(() =>
			expect(onConfirm).toHaveBeenCalledWith({
				reason: confirmedScheduleConflictReason("enp"),
				reasonCode: "schedule_conflict",
			})
		)
	})

	it("submits Expensive for client without free-text", async () => {
		const onConfirm = vi.fn()
		render(
			<CancelAppointmentDialog open onOpenChange={() => {}} actor="client" onConfirm={onConfirm} />
		)
		await selectReason("Expensive")
		expect(screen.getByText("The quotation or service fee is too high.")).toBeVisible()
		await userEvent.click(screen.getByRole("button", { name: "Confirm Cancellation" }))
		await waitFor(() =>
			expect(onConfirm).toHaveBeenCalledWith({
				reason: "Expensive",
				reasonCode: "expensive",
			})
		)
	})

	it("Go Back closes without confirming", async () => {
		const onConfirm = vi.fn()
		const onOpenChange = vi.fn()
		render(
			<CancelAppointmentDialog
				open
				onOpenChange={onOpenChange}
				actor="client"
				onConfirm={onConfirm}
			/>
		)
		await userEvent.click(screen.getByRole("button", { name: "Go Back" }))
		expect(onConfirm).not.toHaveBeenCalled()
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it("blocks duplicate confirm while pending", () => {
		const onConfirm = vi.fn()
		render(
			<CancelAppointmentDialog
				open
				onOpenChange={() => {}}
				actor="client"
				isPending
				onConfirm={onConfirm}
			/>
		)
		expect(screen.getByRole("button", { name: "Cancelling…" })).toBeDisabled()
		expect(screen.getByRole("combobox")).toBeDisabled()
		expect(screen.getByRole("button", { name: "Go Back" })).toBeDisabled()
		expect(onConfirm).not.toHaveBeenCalled()
	})

	it("shows non-refundable fee notice for live REN cancel", () => {
		render(
			<CancelAppointmentDialog
				open
				onOpenChange={() => {}}
				actor="client"
				inSessionRen
				onConfirm={() => {}}
			/>
		)
		expect(screen.getByRole("heading", { name: "Cancel ongoing session" })).toBeVisible()
		expect(
			screen.getByText(/Platform fees are not refundable when an ongoing session is cancelled/i)
		).toBeVisible()
		expect(screen.getByText(/schedule or reschedule a new session with your ENP/i)).toBeVisible()
	})

	it("shows ENP paid-booking refund note before confirm", () => {
		render(
			<CancelAppointmentDialog
				open
				onOpenChange={() => {}}
				actor="enp"
				enpPaidBookingNotice="This consultation was paid (₱100). Under the platform policy, that payment is not refunded when you cancel."
				onConfirm={() => {}}
			/>
		)
		expect(screen.getByRole("note")).toHaveTextContent(/not refunded when you cancel/i)
		expect(screen.getByRole("note")).toHaveTextContent(/₱100/)
	})
})
