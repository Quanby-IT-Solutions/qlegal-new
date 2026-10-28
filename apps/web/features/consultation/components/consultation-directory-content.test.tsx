import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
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
				? Array.from({ length: 12 }, (_, index) =>
						entry(`lawyer-${index + 1}`, `Lawyer ${index + 1}`)
					)
				: [
						entry("enp-1", "Notary"),
						...Array.from({ length: 12 }, (_, index) =>
							entry(`lawyer-${index + 1}`, `Lawyer ${index + 1}`)
						),
					],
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

vi.mock("./consultation-chat-dialog", () => ({ ConsultationChatDialog: () => null }))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
	usePathname: () => "/consultation",
	useSearchParams: () => new URLSearchParams(),
}))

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

describe("lawyer directory pagination", () => {
	beforeEach(() => {
		queryState.lawyersPending = false
	})

	it("filters the directory to lawyers or ENPs", async () => {
		const user = userEvent.setup()
		render(<ConsultationDirectoryContent isLoggedIn={false} />)

		expect(screen.getByRole("button", { name: "All", pressed: true })).toBeInTheDocument()
		expect(screen.getByText("Notary")).toBeInTheDocument()
		expect(screen.getByText("Lawyer 1")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Lawyers" }))

		expect(screen.queryByText("Notary")).not.toBeInTheDocument()
		expect(screen.getByText("Lawyer 1")).toBeInTheDocument()
		expect(screen.getByText("Lawyer 5")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "ENPs" }))

		expect(screen.getByText("Notary")).toBeInTheDocument()
		expect(screen.queryByText("Lawyer 1")).not.toBeInTheDocument()
	})

	it("changes the page size and advances through the remaining results", async () => {
		const user = userEvent.setup()
		render(<ConsultationDirectoryContent isLoggedIn={false} />)

		expect(screen.getByRole("combobox", { name: "Results per page" })).toHaveTextContent("5")
		expect(screen.getByText("Page 1 of 3")).toBeInTheDocument()
		expect(screen.getByText("Lawyer 4")).toBeInTheDocument()
		expect(screen.queryByText("Lawyer 5")).not.toBeInTheDocument()

		const nextPage = document.querySelector('[aria-label="Go to next page"]')
		expect(nextPage).not.toBeNull()
		fireEvent.click(nextPage!)

		expect(screen.getByText("Page 2 of 3")).toBeInTheDocument()
		expect(screen.getByText("Lawyer 5")).toBeInTheDocument()
		expect(screen.queryByText("Lawyer 4")).not.toBeInTheDocument()

		await user.click(screen.getByRole("combobox", { name: "Results per page" }))
		await user.click(await screen.findByRole("option", { name: "10" }))

		expect(screen.getByText("Page 1 of 2")).toBeInTheDocument()
		expect(screen.getByText("Lawyer 9")).toBeInTheDocument()
		expect(screen.queryByText("Lawyer 10")).not.toBeInTheDocument()
	})
})
