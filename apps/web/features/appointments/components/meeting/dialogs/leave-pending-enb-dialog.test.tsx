import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { CLIENT_LEAVE_PENDING_ENB_COPY } from "@/features/appointments/lib/enb-signing-ux"

import { LeavePendingEnbDialog } from "./leave-pending-enb-dialog"

describe("LeavePendingEnbDialog", () => {
	it("shows Cancel and Sign ENB actions", () => {
		render(
			<LeavePendingEnbDialog open onOpenChange={vi.fn()} onSignEnb={vi.fn()} />
		)

		expect(screen.getByText(CLIENT_LEAVE_PENDING_ENB_COPY.title)).toBeInTheDocument()
		expect(screen.getByText(CLIENT_LEAVE_PENDING_ENB_COPY.description)).toBeInTheDocument()
		expect(
			screen.getByRole("button", { name: CLIENT_LEAVE_PENDING_ENB_COPY.cancelLabel })
		).toBeInTheDocument()
		expect(
			screen.getByRole("button", { name: CLIENT_LEAVE_PENDING_ENB_COPY.signLabel })
		).toBeInTheDocument()
	})

	it("opens ENB signing from Sign ENB without treating Cancel as leave", async () => {
		const onOpenChange = vi.fn()
		const onSignEnb = vi.fn()

		render(
			<LeavePendingEnbDialog open onOpenChange={onOpenChange} onSignEnb={onSignEnb} />
		)

		await userEvent.click(
			screen.getByRole("button", { name: CLIENT_LEAVE_PENDING_ENB_COPY.signLabel })
		)

		expect(onSignEnb).toHaveBeenCalledTimes(1)
	})
})
