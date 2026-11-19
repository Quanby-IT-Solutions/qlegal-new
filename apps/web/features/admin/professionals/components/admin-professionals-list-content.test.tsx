import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AdminProfessionalsListContent } from "./admin-professionals-list-content"

const state = vi.hoisted(() => ({
	qs: "",
	replace: vi.fn(),
	lastInput: null as unknown,
	result: {} as Record<string, unknown>,
	refetch: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: state.replace }),
	usePathname: () => "/admin/professionals",
	useSearchParams: () => new URLSearchParams(state.qs),
}))
vi.mock("@/features/admin/professionals/api/professionals.hooks", () => ({
	useProfessionalsQuery: (input: unknown) => {
		state.lastInput = input
		return { refetch: state.refetch, isFetching: false, ...state.result }
	},
}))

const row = {
	userId: "u1",
	displayName: "Ana Reyes",
	photoUrl: null,
	email: "ana@example.test",
	phoneE164: "+639171234567",
	role: "enp",
	roleLabel: "ENP",
	certificateStatus: "approved",
	notarization: { available: false, reason: "missing_roll" },
	sc: { status: "active", syncedAt: "2026-11-16T02:00:00.000Z" },
	commissionValidUntil: "2026-11-27",
	validity: "expiring",
	daysLeft: 10,
	credentials: { present: 5, total: 6, missing: ["Roll"] },
	subOrgName: "Reyes Law",
	submittedAt: null,
	reviewedAt: null,
}

describe("AdminProfessionalsListContent (T-008 design §8)", () => {
	beforeEach(() => {
		state.qs = ""
		state.replace.mockReset()
		state.refetch.mockReset()
	})

	it("renders rows with role, chips, validity, credentials and an Open link keeping filters", () => {
		state.qs = "role=enp&page=1"
		state.result = { isPending: false, isError: false, data: { items: [row], total: 1 } }
		render(<AdminProfessionalsListContent />)
		expect(screen.getByText("Ana Reyes")).toBeInTheDocument()
		expect(screen.getByText("+639171234567")).toBeInTheDocument()
		expect(screen.getByText("Can't notarize: Roll missing")).toBeInTheDocument()
		expect(screen.getByText(/27 Nov 2026 · 10 days/)).toBeInTheDocument()
		expect(screen.getByText("5/6 credentials")).toBeInTheDocument()
		expect(screen.getByText("Missing: Roll")).toBeInTheDocument()
		expect(screen.getByText("Showing 1–1 of 1 professionals · Page 1 of 1")).toBeInTheDocument()
		expect(screen.getByLabelText("Open Ana Reyes").closest("a")).toHaveAttribute(
			"href",
			"/admin/professionals/u1?role=enp"
		)
		expect(state.lastInput).toEqual({ role: "enp", page: 1, pageSize: 25 })
	})

	it("toggles filters into the query string with aria-pressed", () => {
		state.result = { isPending: false, isError: false, data: { items: [row], total: 1 } }
		render(<AdminProfessionalsListContent />)
		const expiring = screen.getByRole("button", { name: /Expiring ≤30 days/ })
		expect(expiring).toHaveAttribute("aria-pressed", "false")
		fireEvent.click(expiring)
		expect(state.replace).toHaveBeenCalledWith("/admin/professionals?expiring=1", {
			scroll: false,
		})
	})

	it("shows empty, no-results and error states", () => {
		state.result = { isPending: false, isError: false, data: { items: [], total: 0 } }
		const { unmount } = render(<AdminProfessionalsListContent />)
		expect(screen.getByText("No professionals yet")).toBeInTheDocument()
		unmount()

		state.qs = "q=99999&missing=1"
		const second = render(<AdminProfessionalsListContent />)
		expect(screen.getByText("No professionals match")).toBeInTheDocument()
		expect(
			screen.getByText(/No results for “99999” with missing credential\. Roll and NPN/)
		).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Clear filters" }))
		expect(state.replace).toHaveBeenCalledWith("/admin/professionals", { scroll: false })
		second.unmount()

		state.qs = "role=lawyer"
		state.result = { isPending: false, isError: true, data: undefined }
		render(<AdminProfessionalsListContent />)
		expect(screen.getByText("Couldn't load professionals")).toBeInTheDocument()
		expect(
			screen.getByText("Something went wrong on our side. Your filters are kept.")
		).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Try again" }))
		expect(state.refetch).toHaveBeenCalled()
	})

	it("shows a loading skeleton", () => {
		state.result = { isPending: true, isError: false, data: undefined }
		render(<AdminProfessionalsListContent />)
		expect(screen.getByText("Loading professionals")).toBeInTheDocument()
	})
})
