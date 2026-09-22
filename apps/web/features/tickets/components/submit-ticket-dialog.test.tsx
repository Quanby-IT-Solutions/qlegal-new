import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SubmitTicketDialog } from "./submit-ticket-dialog"

const submitTicket = vi.hoisted(() => ({
	isPending: false,
	mutateAsync: vi.fn(),
}))

vi.mock("sonner", () => ({
	toast: { success: vi.fn() },
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { name: "Ada Lovelace", email: "ada@example.test" },
		isPending: false,
	}),
}))

vi.mock("@/features/tickets/api/tickets.hooks", () => ({
	useSubmitMyTicketMutation: () => submitTicket,
}))

/** Base UI menus inside dialogs often fail to open in jsdom; stub the control. */
vi.mock("@/core/components/radio-dropdown", () => ({
	RadioDropdown: ({
		value,
		onValueChange,
		options,
		"aria-label": ariaLabel,
	}: {
		"value": string
		"onValueChange": (value: string) => void
		"options": readonly { value: string; label: string }[]
		"aria-label"?: string
	}) => (
		<select
			aria-label={ariaLabel}
			value={value}
			onChange={event => onValueChange(event.target.value)}
		>
			{options.map(option => (
				<option key={option.value} value={option.value}>
					{option.label}
				</option>
			))}
		</select>
	),
}))

describe("SubmitTicketDialog", () => {
	it("submits the selected category for an authenticated ticket", async () => {
		submitTicket.mutateAsync.mockResolvedValue({
			id: 7,
			ticketCode: "LEGAL-7-TICKET",
			category: "legal",
			name: "Ada Lovelace",
			email: "ada@example.test",
			subject: "Contract question",
			priority: "medium",
			concern: "Please review this contract.",
			status: "received",
			authorId: "user_1",
			firstViewedAt: null,
			firstViewedByUserId: null,
			isUnread: true,
			timeline: [],
			createdAt: new Date("2026-09-14T00:00:00.000Z"),
			updatedAt: new Date("2026-09-14T00:00:00.000Z"),
		})

		const user = userEvent.setup()
		render(
			<SubmitTicketDialog open onOpenChange={vi.fn()}>
				<button type="button">Open</button>
			</SubmitTicketDialog>
		)

		await user.type(screen.getByLabelText("Subject"), "Contract question")
		await user.selectOptions(screen.getByLabelText("Category"), "legal")
		await user.type(screen.getByLabelText("Concern"), "Please review this contract.")
		await user.click(screen.getByRole("button", { name: "Submit ticket" }))

		await waitFor(() => {
			expect(submitTicket.mutateAsync).toHaveBeenCalledWith(
				expect.objectContaining({ category: "legal" })
			)
		})
	})
})
