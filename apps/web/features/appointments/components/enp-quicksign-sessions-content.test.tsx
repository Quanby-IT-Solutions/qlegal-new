import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { QuicksignProject } from "@repo/contracts"

import { EnpQuicksignSessionsContent } from "./enp-quicksign-sessions-content"

const fixture = vi.hoisted(() => ({ preFinalize: false, completed: false, noBooking: false }))
const push = vi.fn()
const mutateAsync = vi.fn()
const cancelProject = vi.fn()

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push }),
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useCancelAppointmentMutation: () => ({
		mutateAsync,
		isPending: false,
	}),
}))

vi.mock("@/features/quicksign/api/quicksign.hooks", () => ({
	useCancelInPersonQuicksignSessionMutation: () => ({
		mutateAsync: cancelProject,
		isPending: false,
	}),
	useInPersonQuicksignSessionsQuery: () => ({
		data: [
			{
				id: "qs_open",
				title: "Open IEN session",
				description: null,
				ownerId: "enp_1",
				ownerName: "Atty. Reyes",
				status: "pending_signatures",
				signingMode: "live",
				documentFileId: "file_1",
				documentUrl: "https://example.test/doc.pdf",
				doconchainProjectUuid: "dc-1",
				appointmentId: fixture.preFinalize ? null : "apt_1",
				cancellationAppointmentId:
					fixture.preFinalize && !fixture.noBooking ? "review_apt_1" : null,
				plotCompletedAt: fixture.preFinalize ? null : "2026-11-06T01:00:00.000Z",
				signatories: [
					{
						id: "sig_p",
						name: "Maya Cruz",
						email: "maya@example.test",
						role: "principal",
						signedAt: null,
						order: 1,
					},
					{
						id: "sig_n",
						name: "Atty. Reyes",
						email: "enp@example.test",
						role: "notary",
						signedAt: null,
						order: 99,
					},
				],
				documentTypes: [],
				expiresAt: null,
				completedAt: fixture.completed ? "2026-11-06T02:00:00.000Z" : null,
				createdAt: "2026-11-06T00:00:00.000Z",
				updatedAt: "2026-11-06T01:00:00.000Z",
			} satisfies QuicksignProject,
		],
		isLoading: false,
		isError: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/quicksign/lib/quicksign-session", async () => {
	const actual = await vi.importActual<typeof import("@/features/quicksign/lib/quicksign-session")>(
		"@/features/quicksign/lib/quicksign-session"
	)
	return {
		...actual,
		primeQuicksignProjectResume: vi.fn(),
	}
})

describe("EnpQuicksignSessionsContent", () => {
	beforeEach(() => {
		fixture.preFinalize = false
		fixture.noBooking = false
		fixture.completed = false
		vi.clearAllMocks()
	})
	it.each([false, true])("cancels the plotting session (no booking=%s)", async noBooking => {
		fixture.noBooking = noBooking
		fixture.preFinalize = true
		const user = userEvent.setup()
		render(<EnpQuicksignSessionsContent />)
		expect(screen.getByText("Plot signatures")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Cancel" }))
		screen.getByRole("combobox").focus()
		await user.keyboard("{ArrowDown}")
		await user.click(await screen.findByRole("option", { name: /Other/i }))
		await user.type(screen.getByLabelText("Tell us more"), "Cannot proceed today")
		if (noBooking) {
			// Zero-fee/no-booking: truthful session copy, no payment-credit text.
			expect(screen.getByRole("heading", { name: "Cancel IEN session" })).toBeInTheDocument()
			expect(screen.queryByText(/saved as a credit/i)).not.toBeInTheDocument()
		} else {
			expect(screen.getByText(/1 Qredit \(PHP 50\)/i)).toBeInTheDocument()
		}
		await user.click(
			screen.getByRole("button", { name: noBooking ? "Cancel IEN session" : "Cancel appointment" })
		)
		expect(noBooking ? cancelProject : mutateAsync).toHaveBeenCalledWith({
			id: noBooking ? "qs_open" : "review_apt_1",
			reason: "Cannot proceed today",
			reasonCode: "other",
		})
	})
	it("does not offer cancellation for finished sessions", () => {
		fixture.preFinalize = true
		fixture.completed = true
		render(<EnpQuicksignSessionsContent />)
		expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument()
	})
	it("offers REN-style Cancel for linked appointments and no Delete action", async () => {
		const user = userEvent.setup()
		render(<EnpQuicksignSessionsContent />)

		expect(screen.getByRole("button", { name: "Resume session" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Cancel" }))
		expect(screen.getByRole("heading", { name: "Cancel appointment" })).toBeInTheDocument()
	})
})
