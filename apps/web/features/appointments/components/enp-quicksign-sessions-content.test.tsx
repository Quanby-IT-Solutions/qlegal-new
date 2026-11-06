import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { QuicksignProject } from "@repo/contracts"

import { EnpQuicksignSessionsContent } from "./enp-quicksign-sessions-content"

const push = vi.fn()
const mutateAsync = vi.fn()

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
				appointmentId: "apt_1",
				plotCompletedAt: "2026-11-06T01:00:00.000Z",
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
				completedAt: null,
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
	it("offers REN-style Cancel for linked appointments and no Delete action", async () => {
		const user = userEvent.setup()
		render(<EnpQuicksignSessionsContent />)

		expect(screen.getByRole("button", { name: "Resume session" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Cancel" }))
		expect(screen.getByRole("heading", { name: "Cancel appointment" })).toBeInTheDocument()
	})
})
