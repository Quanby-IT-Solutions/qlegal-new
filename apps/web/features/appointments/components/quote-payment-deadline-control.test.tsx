import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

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

		await user.click(screen.getByRole("button", { name: "Set payment deadline" }))
		await user.click(screen.getByRole("button", { name: "1 hour" }))
		await user.click(screen.getByRole("button", { name: "Start deadline · 1 hour" }))

		expect(mutate).toHaveBeenCalledWith(
			{ id: "apt_1", durationMinutes: 60 },
			expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) })
		)

		await user.click(screen.getByRole("button", { name: "Days" }))
		await user.clear(screen.getByRole("spinbutton", { name: "Custom payment window" }))
		await user.type(screen.getByRole("spinbutton", { name: "Custom payment window" }), "2")
		await user.click(screen.getByRole("button", { name: "Start deadline · 2 days" }))

		expect(mutate).toHaveBeenLastCalledWith(
			{ id: "apt_1", durationMinutes: 2 * 24 * 60 },
			expect.any(Object)
		)
	})

	it("keeps an invalid custom length from starting", async () => {
		const user = userEvent.setup()
		mutate.mockClear()
		render(<QuotePaymentDeadlineControl appointmentId="apt_1" />)

		await user.click(screen.getByRole("button", { name: "Set payment deadline" }))
		await user.clear(screen.getByRole("spinbutton", { name: "Custom payment window" }))
		await user.type(screen.getByRole("spinbutton", { name: "Custom payment window" }), "10")

		expect(screen.getByText("Use 15 minutes up to 7 days.")).toBeVisible()
		expect(screen.getByRole("button", { name: "Start deadline" })).toBeDisabled()
		expect(mutate).not.toHaveBeenCalled()
	})
})
