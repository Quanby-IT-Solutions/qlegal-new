import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { QuotePaymentDeadlineControl } from "./quote-payment-deadline-control"

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useSetQuotePaymentDeadlineMutation: () => ({
		mutate,
		isPending: false,
	}),
}))

describe("QuotePaymentDeadlineControl", () => {
	it("starts a preset window and a custom length", async () => {
		const user = userEvent.setup()
		mutate.mockClear()
		render(<QuotePaymentDeadlineControl appointmentId="apt_1" />)

		await user.click(screen.getByRole("button", { name: "Send payment notice" }))
		expect(screen.getByRole("button", { name: "Send notice · 1 day" })).toBeEnabled()
		await user.click(screen.getByRole("button", { name: "1 hour" }))
		await user.click(screen.getByRole("button", { name: "Send notice · 1 hour" }))

		expect(mutate).toHaveBeenCalledWith(
			{ id: "apt_1", durationMinutes: 60 },
			expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) })
		)

		await user.click(screen.getByRole("button", { name: "Days" }))
		await user.clear(screen.getByRole("spinbutton", { name: "Custom payment window" }))
		await user.type(screen.getByRole("spinbutton", { name: "Custom payment window" }), "2")
		await user.click(screen.getByRole("button", { name: "Send notice · 2 days" }))

		expect(mutate).toHaveBeenLastCalledWith(
			{ id: "apt_1", durationMinutes: 2 * 24 * 60 },
			expect.any(Object)
		)
	})

	it("keeps an invalid custom length from starting", async () => {
		const user = userEvent.setup()
		mutate.mockClear()
		render(<QuotePaymentDeadlineControl appointmentId="apt_1" />)

		await user.click(screen.getByRole("button", { name: "Send payment notice" }))
		await user.clear(screen.getByRole("spinbutton", { name: "Custom payment window" }))
		await user.type(screen.getByRole("spinbutton", { name: "Custom payment window" }), "10")

		expect(screen.getByText("Use 15 minutes up to 7 days.")).toBeVisible()
		expect(screen.getByRole("button", { name: "Send notice" })).toBeDisabled()
		expect(mutate).not.toHaveBeenCalled()
	})

	it("sheet presentation: only the trigger renders, the same picker opens as a bottom sheet", async () => {
		const user = userEvent.setup()
		mutate.mockClear()
		render(
			<QuotePaymentDeadlineControl
				appointmentId="apt_1"
				presentation="sheet"
				triggerClassName="h-12 rounded-xl text-base"
			/>
		)

		expect(screen.queryByText("No payment deadline yet. The quote stays open.")).toBeNull()
		const trigger = screen.getByRole("button", { name: "Send payment notice" })
		expect(trigger.className).toContain("rounded-xl")
		expect(trigger.className).not.toContain("rounded-full")
		await user.click(trigger)
		const sheet = await screen.findByTestId("payment-window-sheet")
		expect(sheet).toHaveAttribute("data-side", "bottom")
		await user.click(screen.getByRole("button", { name: "1 hour" }))
		await user.click(screen.getByRole("button", { name: "Send notice · 1 hour" }))
		expect(mutate).toHaveBeenCalledWith({ id: "apt_1", durationMinutes: 60 }, expect.any(Object))
	})

	describe("time left label", () => {
		beforeEach(() => {
			vi.useFakeTimers()
			vi.setSystemTime(new Date("2026-10-29T00:00:00.000Z"))
		})

		afterEach(() => {
			vi.useRealTimers()
		})

		it("shows the open deadline as hh:mm:ss", () => {
			render(
				<QuotePaymentDeadlineControl
					appointmentId="apt_1"
					quoteExpiresAt="2026-10-30T00:00:00.000Z"
				/>
			)

			expect(screen.getByText(/24:00:00 left/)).toBeVisible()
			expect(screen.queryByText(/1d/)).not.toBeInTheDocument()
			expect(screen.queryByText(/1h /)).not.toBeInTheDocument()
		})
	})

	it("keeps change deadline after a notice is already out", async () => {
		const user = userEvent.setup()
		mutate.mockClear()
		render(
			<QuotePaymentDeadlineControl
				appointmentId="apt_1"
				quoteExpiresAt="2026-10-29T01:00:00.000Z"
			/>
		)

		await user.click(screen.getByRole("button", { name: "Change deadline" }))
		expect(
			screen.getByText(/A new window replaces the current one and starts from now/)
		).toBeVisible()
		await user.click(screen.getByRole("button", { name: "1 hour" }))
		await user.click(screen.getByRole("button", { name: "Update deadline · 1 hour" }))

		expect(mutate).toHaveBeenCalledWith(
			{ id: "apt_1", durationMinutes: 60 },
			expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) })
		)
	})
})
