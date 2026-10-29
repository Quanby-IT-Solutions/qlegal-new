import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { NotaryDirectoryEntry } from "@repo/contracts"

import { ConsultationLawyerCard } from "./consultation-lawyer-card"

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
	usePathname: () => "/consultation",
	useSearchParams: () => new URLSearchParams(),
}))

/** Needs a QueryClient and fetches slots; the badge and headings are the subject here. */
vi.mock("./consultation-schedule-grid", () => ({
	ConsultationScheduleGrid: () => null,
	consultationSlotKey: () => "slot",
}))

function entry(): NotaryDirectoryEntry {
	return {
		id: "pro-1",
		firstName: "Maria",
		lastName: "Santos",
		email: "maria@example.com",
		city: "Makati",
		province: "Metro Manila",
		specializations: [],
		legalSpecializations: ["Corporate Law"],
		bionote: null,
		baseFee: 0,
		availableModes: ["remote"],
		rating: 0,
		reviewCount: 0,
		isOnline: false,
		avatarUrl: null,
	} as NotaryDirectoryEntry
}

function renderCard(kind: "lawyer" | "enp") {
	return render(<ConsultationLawyerCard lawyer={entry()} kind={kind} onSelectSlot={vi.fn()} />)
}

describe("what the card says about a professional", () => {
	it("marks a commissioned one by what the client can do with them", () => {
		renderCard("enp")
		// The one difference a client can act on: this person can notarize the document
		// afterwards. The badge used to read "ENP", which named a credential, not a use.
		expect(screen.getByText("Also notarizes")).toBeInTheDocument()
	})

	it("says nothing extra about one who cannot notarize yet", () => {
		renderCard("lawyer")
		expect(screen.queryByText("Also notarizes")).not.toBeInTheDocument()
		// Not "Lawyer" either — everyone in a consultation directory is one, so the badge
		// drew a line where there is none, and silently covered revoked commissions too.
		expect(screen.queryByText("Lawyer")).not.toBeInTheDocument()
	})

	it("calls everyone in a consultation directory a lawyer, commission or not", () => {
		renderCard("enp")
		expect(screen.getByText("About the lawyer")).toBeInTheDocument()
	})
})
