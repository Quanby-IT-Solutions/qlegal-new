import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SecretaryConsoleContent } from "./secretary-console-content"

const mocks = vi.hoisted(() => ({
	replace: vi.fn(),
	searchParams: "date=2026-09-07",
	useSecretaryOverviewQuery: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	usePathname: () => "/secretary",
	useRouter: () => ({ replace: mocks.replace }),
	useSearchParams: () => new URLSearchParams(mocks.searchParams),
}))

vi.mock("@/features/secretary/api/secretary.hooks", () => ({
	useSecretaryAssignedEnpsQuery: () => ({
		isPending: false,
		data: [
			{
				id: "enp-1",
				name: "ENP One",
				email: "enp1@example.com",
				assignmentId: "m1",
				assignedAt: "2026-09-01T00:00:00.000Z",
			},
		],
	}),
	useSecretaryOverviewQuery: mocks.useSecretaryOverviewQuery,
}))

describe("SecretaryConsoleContent", () => {
	function overviewWithAppointments() {
		return {
			isPending: false,
			data: {
				selectedDate: "2026-09-07",
				dateLabels: {
					appointments: "Scheduled on selected date",
					documentReviews: "Created on selected date",
					enbAccessRequests: "Requested on selected date",
					registryActs: "Executed on selected date",
				},
				assignedEnps: [],
				metrics: {
					appointments: 1,
					documentReviews: 0,
					quicksignProjects: 0,
					enbAccessRequests: 0,
					registryActs: 0,
					pendingScSyncs: 0,
				},
				currentAppointments: [
					{
						id: "appt-current",
						enpUserId: "enp-1",
						enpName: "ENP One",
						clientUserId: "client-2",
						title: "Ongoing Acknowledgment",
						status: "in_session",
						scheduledAt: "2026-09-07T01:00:00.000Z",
						durationMinutes: 45,
						sessionMode: "hybrid",
						notarizationType: "acknowledgment",
						files: [{ fileObjectId: "file-1", displayName: "document.pdf" }],
						createdAt: "2026-09-01T00:00:00.000Z",
					},
				],
				upcomingAppointments: [
					{
						id: "appt-1",
						enpUserId: "enp-1",
						enpName: "ENP One",
						clientUserId: "client-1",
						title: "Affidavit",
						status: "confirmed",
						scheduledAt: "2026-09-07T02:00:00.000Z",
						durationMinutes: 30,
						sessionMode: "remote",
						notarizationType: "jurat",
						files: [],
						createdAt: "2026-09-01T00:00:00.000Z",
					},
				],
				actionQueue: {
					needsQuote: 0,
					quoteSent: 0,
					needsReassignment: 0,
					awaitingClientReassignment: 0,
					pendingEnbAccess: 0,
					pendingScSyncs: 0,
				},
				enpWorkload: [],
			},
		}
	}

	function overviewWithQueues() {
		return {
			isPending: false,
			data: {
				selectedDate: "2026-09-07",
				dateLabels: {
					appointments: "Scheduled on selected date",
					documentReviews: "Created on selected date",
					enbAccessRequests: "Requested on selected date",
					registryActs: "Executed on selected date",
				},
				assignedEnps: [],
				metrics: {
					appointments: 0,
					documentReviews: 0,
					quicksignProjects: 0,
					enbAccessRequests: 0,
					registryActs: 0,
					pendingScSyncs: 0,
				},
				currentAppointments: [],
				upcomingAppointments: [],
				actionQueue: {
					needsQuote: 2,
					quoteSent: 3,
					needsReassignment: 4,
					awaitingClientReassignment: 5,
					pendingEnbAccess: 6,
					pendingScSyncs: 7,
				},
				enpWorkload: [
					{
						enpUserId: "enp-1",
						enpName: "ENP One",
						appointments: 8,
						inSession: 1,
						documentReviews: 9,
						needsReassignment: 4,
					},
				],
			},
		}
	}

	beforeEach(() => {
		mocks.replace.mockClear()
		mocks.searchParams = "date=2026-09-07"
		mocks.useSecretaryOverviewQuery.mockReturnValue({
			isPending: false,
			data: {
				selectedDate: "2026-09-07",
				dateLabels: {
					appointments: "Scheduled on selected date",
					documentReviews: "Created on selected date",
					enbAccessRequests: "Requested on selected date",
					registryActs: "Executed on selected date",
				},
				assignedEnps: [],
				metrics: {
					appointments: 0,
					documentReviews: 0,
					quicksignProjects: 0,
					enbAccessRequests: 0,
					registryActs: 0,
					pendingScSyncs: 0,
				},
				currentAppointments: [],
				upcomingAppointments: [],
				actionQueue: {
					needsQuote: 0,
					quoteSent: 0,
					needsReassignment: 0,
					awaitingClientReassignment: 0,
					pendingEnbAccess: 0,
					pendingScSyncs: 0,
				},
				enpWorkload: [],
			},
		})
	})

	it("renders selected-date overview controls", () => {
		render(<SecretaryConsoleContent />)

		expect(screen.getByRole("button", { name: "Previous Day" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Next Day" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Tomorrow" })).toBeInTheDocument()
		expect(screen.getByLabelText("Selected Date")).toHaveValue("2026-09-07")
	})

	it("renders timestamp semantics for selected-date datasets", () => {
		render(<SecretaryConsoleContent />)

		expect(screen.getByText("Appointments: Scheduled on selected date")).toBeInTheDocument()
		expect(screen.getByText("Document reviews: Created on selected date")).toBeInTheDocument()
		expect(screen.getByText("ENB access: Requested on selected date")).toBeInTheDocument()
		expect(screen.getByText("Registry acts: Executed on selected date")).toBeInTheDocument()
	})

	it("calls the overview query with selected date and requested ENP", () => {
		mocks.searchParams = "date=2026-09-07&enpUserId=enp-1"

		render(<SecretaryConsoleContent />)

		expect(mocks.useSecretaryOverviewQuery).toHaveBeenCalledWith({
			enpUserId: "enp-1",
			from: "2026-09-07",
			to: "2026-09-07",
		})
	})

	it("uses changed URL ENP state after rerender", () => {
		mocks.searchParams = "date=2026-09-07&enpUserId=enp-1"
		const { rerender } = render(<SecretaryConsoleContent />)

		mocks.useSecretaryOverviewQuery.mockClear()
		mocks.searchParams = "date=2026-09-07"
		rerender(<SecretaryConsoleContent />)

		expect(mocks.useSecretaryOverviewQuery).toHaveBeenLastCalledWith({
			from: "2026-09-07",
			to: "2026-09-07",
		})
	})

	it("replaces the URL when the selected date changes", () => {
		mocks.searchParams = "date=2026-09-07&enpUserId=enp-1"
		render(<SecretaryConsoleContent />)

		fireEvent.change(screen.getByLabelText("Selected Date"), {
			target: { value: "2026-09-08" },
		})

		expect(mocks.replace).toHaveBeenCalledWith("/secretary?date=2026-09-08&enpUserId=enp-1", {
			scroll: false,
		})
	})

	it("renders current and upcoming appointment rows", () => {
		mocks.useSecretaryOverviewQuery.mockReturnValue(overviewWithAppointments())

		render(<SecretaryConsoleContent />)

		expect(screen.getByRole("heading", { name: "Current Appointments" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Selected-Date Agenda" })).toBeInTheDocument()
		expect(screen.getByText("Ongoing Acknowledgment")).toBeInTheDocument()
		expect(screen.getByText("Affidavit")).toBeInTheDocument()
		expect(screen.getAllByText("ENP One")).toHaveLength(3)
		expect(screen.getByText("Remote")).toBeInTheDocument()
		expect(screen.getByText("Hybrid")).toBeInTheDocument()
	})

	it("renders an empty selected-date agenda row", () => {
		render(<SecretaryConsoleContent />)

		expect(screen.getByRole("heading", { name: "Selected-Date Agenda" })).toBeInTheDocument()
		expect(screen.getByText("No appointments scheduled for this date.")).toBeInTheDocument()
	})

	it("renders secretary action queue counts", () => {
		mocks.useSecretaryOverviewQuery.mockReturnValue(overviewWithQueues())
		mocks.searchParams = "date=2026-09-07&enpUserId=enp-1"

		render(<SecretaryConsoleContent />)

		expect(screen.getByRole("link", { name: "Needs Quote 2" })).toHaveAttribute(
			"href",
			"/secretary/requests?date=2026-09-07&enpUserId=enp-1"
		)
		expect(screen.getByRole("link", { name: "Quote Sent 3" })).toHaveAttribute(
			"href",
			"/secretary/requests?view=quote_sent&date=2026-09-07&enpUserId=enp-1"
		)
		expect(screen.getByRole("link", { name: "Needs Reassignment 4" })).toHaveAttribute(
			"href",
			"/secretary/requests?view=cancelled&date=2026-09-07&enpUserId=enp-1"
		)
		expect(screen.getByRole("link", { name: "Awaiting Client 5" })).toHaveAttribute(
			"href",
			"/secretary/requests?view=cancelled&date=2026-09-07&enpUserId=enp-1"
		)
		expect(screen.getByRole("link", { name: "ENB Access Pending 6" })).toHaveAttribute(
			"href",
			"/secretary/enb-access?date=2026-09-07&enpUserId=enp-1"
		)
		expect(screen.getByRole("link", { name: "SC Sync Failed 7" })).toHaveAttribute(
			"href",
			"/secretary/registry?date=2026-09-07&enpUserId=enp-1"
		)
	})

	it("renders ENP workload rows", () => {
		mocks.useSecretaryOverviewQuery.mockReturnValue(overviewWithQueues())

		render(<SecretaryConsoleContent />)

		expect(screen.getByRole("heading", { name: "ENP Workload" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Appointments" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "In Session" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Reviews" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Reassignment" })).toBeInTheDocument()
		expect(screen.getByRole("row", { name: "ENP One 8 1 9 4" })).toBeInTheDocument()
	})

	it("renders an empty ENP workload row", () => {
		render(<SecretaryConsoleContent />)

		expect(screen.getByRole("heading", { name: "ENP Workload" })).toBeInTheDocument()
		expect(screen.getByText("No ENP workload for this date.")).toBeInTheDocument()
	})
})
