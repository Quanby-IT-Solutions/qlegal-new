import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	CONSULTATION_DURATION_STEP_MINUTES,
	CONSULTATION_RATE_PHP_PER_STEP,
	type NotaryDirectoryEntry,
} from "@repo/contracts"

import { ConsultationDirectoryContent } from "./consultation-directory-content"

const queryState = vi.hoisted(() => ({ pending: false }))
const firmState = vi.hoisted(() => ({
	profile: null as null | { activeContext: string; availableContexts: unknown },
	extra: [] as NotaryDirectoryEntry[],
}))

function entry(
	id: string,
	firstName: string,
	kind?: NotaryDirectoryEntry["kind"]
): NotaryDirectoryEntry {
	return {
		id,
		firstName,
		lastName: "Cruz",
		city: "Manila",
		province: "Metro Manila",
		specializations: [],
		baseFee: 1000,
		availableModes: ["remote"],
		rating: 5,
		reviewCount: 1,
		isOnline: true,
		avatarUrl: null,
		...(kind ? { kind } : {}),
	}
}

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useNotaryDirectoryQuery: () => ({
		data: [
			entry("enp-1", "Notary", "enp"),
			...Array.from({ length: 11 }, (_, index) =>
				entry(`lawyer-${index + 1}`, `Lawyer ${index + 1}`, "lawyer")
			),
			// No `kind` (old payload) must never be shown as an ENP.
			entry("unknown-1", "Unclassified"),
			...firmState.extra,
		],
		isPending: queryState.pending,
		isError: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: firmState.profile }),
}))

vi.mock("./consultation-lawyer-card", () => ({
	lawyerDisplayName: (professional: NotaryDirectoryEntry) => professional.firstName,
	ConsultationLawyerCard: ({ lawyer }: { lawyer: NotaryDirectoryEntry }) => (
		<div>{lawyer.firstName}</div>
	),
}))

/**
 * Hold the fair-rotation shuffle still. These cases are about paging and filtering; the
 * shuffle has its own tests in `lib/directory-rotation.test.ts`.
 */
vi.mock("../lib/directory-rotation", () => ({
	directoryRotationSeed: () => "test",
	rotationRanks: (ids: string[]) => new Map(ids.map((id, index) => [id, index])),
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
		queryState.pending = false
		firmState.profile = null
		firmState.extra = []
	})

	it("groups the firm-workspace pool by enterprise with department chips (T-014 §8.1)", async () => {
		const user = userEvent.setup()
		firmState.profile = {
			activeContext: "firm",
			availableContexts: { firm: { name: "Northwind Holdings" } },
		}
		firmState.extra = [
			{ ...entry("enp-2", "Liza", "enp"), enterpriseName: "Cruz & Associates" },
			{ ...entry("enp-3", "Dominic", "enp"), enterpriseName: "Northwind Holdings" },
		]
		render(<ConsultationDirectoryContent isLoggedIn purpose="notarization" />)

		expect(
			screen.getByText(
				"These are notaries in Northwind Holdings and its departments. Switch to Personal workspace to book a public notary."
			)
		).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Northwind Holdings" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Cruz & Associates" })).toBeInTheDocument()
		expect(screen.queryByText(/@/)).not.toBeInTheDocument()

		// Department chips live in the filters modal.
		await user.click(screen.getByRole("button", { name: "Filters" }))
		expect(screen.getByRole("button", { name: "All departments" })).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Cruz & Associates" }))
		await user.keyboard("{Escape}")
		expect(screen.getByText("Liza")).toBeInTheDocument()
		expect(screen.queryByText("Dominic")).not.toBeInTheDocument()
	})

	it("only renders ENPs and removes the switch to lawyers", () => {
		render(<ConsultationDirectoryContent isLoggedIn={false} purpose="notarization" />)
		expect(
			screen.getByRole("heading", { name: "Find an ENP in the Philippines" })
		).toBeInTheDocument()
		expect(screen.getByText("Notary")).toBeInTheDocument()
		expect(screen.queryByText("Lawyer 1")).not.toBeInTheDocument()
		expect(screen.queryByText("Unclassified")).not.toBeInTheDocument()
		expect(screen.queryByText("Professional")).not.toBeInTheDocument()
	})

	it("shows nothing while the directory is loading", () => {
		queryState.pending = true
		render(<ConsultationDirectoryContent isLoggedIn={false} purpose="notarization" />)
		expect(screen.queryByText("Notary")).not.toBeInTheDocument()
		expect(screen.queryByText("Lawyer")).not.toBeInTheDocument()
	})

	it("shows the directory-results count while searching names inline", async () => {
		const user = userEvent.setup()
		render(<ConsultationDirectoryContent isLoggedIn={false} purpose="notarization" />)

		expect(screen.getByText("Directory results")).toBeInTheDocument()
		expect(screen.getByText("Available ENPs in the Philippines")).toBeInTheDocument()
		expect(screen.getByText("1 active ENPs")).toBeInTheDocument()

		const search = screen.getByRole("textbox", { name: "Search ENPs" })
		await user.type(search, "Manila")

		expect(
			screen.getByText("No ENPs match your filters or are available right now.")
		).toBeInTheDocument()
		expect(screen.getByText("1 active ENPs")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Filters (applied)" })).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Clear search" }))
		expect(search).toHaveValue("")
		expect(screen.getByText("Notary")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument()
	})

	it("keeps search out of the filters dialog and only marks Filters applied for modal filters", async () => {
		const user = userEvent.setup()
		firmState.profile = {
			activeContext: "firm",
			availableContexts: { firm: { name: "Northwind Holdings" } },
		}
		firmState.extra = [
			{ ...entry("enp-2", "Liza", "enp"), enterpriseName: "Cruz & Associates" },
			{ ...entry("enp-3", "Dominic", "enp"), enterpriseName: "Northwind Holdings" },
		]
		render(<ConsultationDirectoryContent isLoggedIn purpose="notarization" />)

		await user.type(screen.getByRole("textbox", { name: "Search ENPs" }), "Liza")
		expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Filters" }))
		const dialog = screen.getByRole("dialog")
		expect(dialog.querySelector("#consultation-search")).toBeNull()
		expect(screen.getByText("No filters applied")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Cruz & Associates" }))
		await user.keyboard("{Escape}")
		expect(screen.getByRole("button", { name: "Filters (applied)" })).toHaveTextContent("1")
	})
})

describe("lawyer directory pagination", () => {
	beforeEach(() => {
		queryState.pending = false
		firmState.profile = null
		firmState.extra = []
	})

	it("shows the consultation booking heading and platform-fee copy", () => {
		render(<ConsultationDirectoryContent isLoggedIn={false} />)

		expect(
			screen.getByRole("heading", { name: "Book a Consultation with a Philippine Lawyer" })
		).toBeInTheDocument()
		expect(
			screen.getByText(
				`Browse the list of available lawyers, select your preferred lawyer and their field of specialization, and choose a convenient appointment slot.`
			)
		).toBeInTheDocument()
	})

	it("lists lawyers and commissioned ENPs together, with no way to sort them apart", () => {
		render(<ConsultationDirectoryContent isLoggedIn={false} />)

		// Both kinds, unfiltered. The old All/Lawyers/ENPs switch sorted on whether someone
		// held a live notarial commission, which decides nothing about a consultation.
		expect(screen.getByText("Notary")).toBeInTheDocument()
		expect(screen.getByText("Lawyer 1")).toBeInTheDocument()

		expect(screen.queryByText("Professional")).not.toBeInTheDocument()
		for (const name of ["All", "Lawyers", "ENPs"]) {
			expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
		}
		expect(screen.getByText("12 active lawyers")).toBeInTheDocument()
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
