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

	it("submits ENP-specific schedule conflict reason", async () => {
		const onConfirm = vi.fn()
		render(
			<CancelAppointmentDialog open onOpenChange={() => {}} actor="enp" onConfirm={onConfirm} />
		)
		await selectReason("Schedule Conflict / Unavailable")
		expect(screen.getByText("You are unavailable at the scheduled time.")).toBeVisible()
		await userEvent.click(screen.getByRole("button", { name: "Confirm Cancellation" }))
		await waitFor(() =>
			expect(onConfirm).toHaveBeenCalledWith({
				reason: "Schedule Conflict / Unavailable",
				reasonCode: "schedule_conflict",
			})
		)
	})

	it("lists ENP confirm reasons without Expensive", async () => {
		const user = userEvent.setup()
		render(
			<CancelAppointmentDialog open onOpenChange={() => {}} actor="enp" onConfirm={() => {}} />
		)
		await user.click(screen.getByRole("combobox"))
		expect(
			await screen.findByRole("option", { name: "Incomplete or Invalid Documents" })
		).toBeVisible()
		expect(
			screen.getByRole("option", { name: "Unable to Proceed with Notarization" })
		).toBeVisible()
		expect(screen.getByRole("option", { name: "Other (Please Specify)" })).toBeVisible()
		expect(screen.queryByRole("option", { name: "Expensive" })).not.toBeInTheDocument()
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
		expect(screen.getByText(/platform fee and EDST are non-refundable/i)).toBeVisible()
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

	it("wraps a long appointment title and stacks footer actions on narrow screens", () => {
		const longTitle = "863861552_1050098631369498_9104674153593429075_n.jpg"
		render(
			<CancelAppointmentDialog
				open
				onOpenChange={() => {}}
				actor="enp"
				inSessionRen
				appointmentTitle={longTitle}
				enpPaidBookingNotice="This appointment was paid. The platform fee and EDST are non-refundable."
				onReschedule={() => {}}
				onConfirm={() => {}}
			/>
		)

		expect(screen.getByRole("heading", { name: "Cancel ongoing session" })).toBeVisible()
		const title = screen.getByText(longTitle)
		expect(title.tagName).toBe("STRONG")
		expect(title).toHaveClass("min-w-0", "break-all")
		expect(title).toHaveClass("[overflow-wrap:anywhere]")

		const content = document.querySelector('[data-slot="alert-dialog-content"]')
		expect(content).toHaveClass(
			"min-w-0",
			"max-w-[calc(100%-2rem)]",
			"max-h-[calc(100dvh-2rem)]",
			"overflow-hidden"
		)

		const footer = document.querySelector('[data-slot="alert-dialog-footer"]')
		expect(footer).toHaveClass("flex-col-reverse", "gap-2", "sm:flex-row", "sm:justify-end")
		expect(screen.getByRole("button", { name: "Go Back" })).toHaveClass("w-full", "sm:w-auto")
		expect(screen.getByRole("button", { name: "Reschedule" })).toHaveClass("w-full", "sm:w-auto")
		expect(screen.getByRole("button", { name: "Confirm Cancellation" })).toHaveClass(
			"w-full",
			"sm:w-auto"
		)
	})
})
