import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { EnpSharedCalendar } from "./enp-shared-calendar"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAllAppointmentsQuery: () => ({ items: [], isLoadingAll: false }),
}))
vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: { id: "enp_1", role: "enp" }, isLoading: false }),
}))
vi.mock("@/features/document-review/api/scoped-document-review-requests", () => ({
	useScopedDocumentReviewRequests: () => ({ requests: [] }),
}))

const SELECTED = new Date(2026, 11, 8)

function renderStrip(onSelectDay = vi.fn()) {
	render(<EnpSharedCalendar strip={{ onSelectDay }} initialSelectedDate={SELECTED} />)
	return onSelectDay
}

describe("EnpSharedCalendar week strip", () => {
	it("shows only the week that holds the selected day, with the legend and Today", () => {
		renderStrip()
		expect(screen.getAllByRole("gridcell")).toHaveLength(7)
		expect(screen.getByRole("gridcell", { name: /Tuesday, December 8/ })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		expect(screen.getByRole("button", { name: /Your appointments/ })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Your uploads/ })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument()
	})

	it("expands to the month and collapses back", () => {
		renderStrip()
		const toggle = screen.getByRole("button", { name: "Expand calendar" })
		expect(toggle).toHaveAttribute("aria-expanded", "false")
		fireEvent.click(toggle)
		expect(screen.getAllByRole("gridcell").length).toBeGreaterThanOrEqual(35)
		const collapse = screen.getByRole("button", { name: "Collapse calendar" })
		expect(collapse).toHaveAttribute("aria-expanded", "true")
		fireEvent.click(collapse)
		expect(screen.getAllByRole("gridcell")).toHaveLength(7)
	})

	it("reports a tapped day so the list can narrow to it", () => {
		const onSelectDay = renderStrip()
		fireEvent.click(screen.getByRole("gridcell", { name: /Thursday, December 10/ }))
		expect(onSelectDay).toHaveBeenCalledTimes(1)
		expect((onSelectDay.mock.calls[0]![0] as Date).getDate()).toBe(10)
	})

	it("moves by week", () => {
		renderStrip()
		fireEvent.click(screen.getByRole("button", { name: "Next week" }))
		const cells = screen.getAllByRole("gridcell")
		expect(within(cells[0]!).getByText("13")).toBeInTheDocument()
	})
})

describe("EnpSharedCalendar desktop", () => {
	it("still renders the full month grid and day panel without the strip prop", () => {
		render(<EnpSharedCalendar initialSelectedDate={SELECTED} />)
		expect(screen.getAllByRole("gridcell").length).toBeGreaterThanOrEqual(35)
		expect(screen.queryByRole("button", { name: "Expand calendar" })).not.toBeInTheDocument()
	})
})
