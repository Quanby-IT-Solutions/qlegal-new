import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { NotaryDirectoryEntry } from "@repo/contracts"

import { ConsultationDirectoryContent } from "./consultation-directory-content"

const queryState = vi.hoisted(() => ({ lawyersPending: false }))

function entry(id: string, firstName: string): NotaryDirectoryEntry {
	return {
		id,
		firstName,
		lastName: "Cruz",
		email: `${id}@example.com`,
		city: "Manila",
		province: "Metro Manila",
		specializations: [],
		baseFee: 1000,
		availableModes: ["remote"],
		rating: 5,
		reviewCount: 1,
		isOnline: true,
		avatarUrl: null,
	}
}

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useNotaryDirectoryQuery: (input: { listing?: string }) => ({
		data:
			input.listing === "lawyers"
				? [entry("lawyer-1", "Lawyer")]
				: [entry("enp-1", "Notary"), entry("lawyer-1", "Lawyer")],
		isPending: input.listing === "lawyers" && queryState.lawyersPending,
		isError: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("./consultation-lawyer-card", () => ({
	lawyerDisplayName: (professional: NotaryDirectoryEntry) => professional.firstName,
	ConsultationLawyerCard: ({ lawyer }: { lawyer: NotaryDirectoryEntry }) => (
		<div>{lawyer.firstName}</div>
	),
}))

vi.mock("./consultation-booking-dialog", () => ({ ConsultationBookingDialog: () => null }))

describe("notarization directory", () => {
	beforeEach(() => {
		queryState.lawyersPending = false
	})

	it("only renders ENPs and removes the switch to lawyers", () => {
		render(<ConsultationDirectoryContent isLoggedIn={false} purpose="notarization" />)
		expect(screen.getByText("Notary")).toBeInTheDocument()
		expect(screen.queryByText("Lawyer")).not.toBeInTheDocument()
		expect(screen.queryByText("Professional")).not.toBeInTheDocument()
	})

	it("waits for lawyer classification before showing ENPs", () => {
		queryState.lawyersPending = true
		render(<ConsultationDirectoryContent isLoggedIn={false} purpose="notarization" />)
		expect(screen.queryByText("Notary")).not.toBeInTheDocument()
		expect(screen.queryByText("Lawyer")).not.toBeInTheDocument()
	})
})
