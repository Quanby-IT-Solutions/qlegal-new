import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SalesEventsContent } from "./sales-events-content"

const hooks = vi.hoisted(() => ({
	useCreateSalesEventMutation: vi.fn(),
	useSalesEventsQuery: vi.fn(),
}))

vi.mock("../api/sales-events.hooks", () => hooks)

function eventRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "event-1",
		name: "QLegal Roadshow",
		description: "September sales booth",
		location: "Makati",
		startsAt: new Date("2026-09-22T10:00:00.000Z"),
		endsAt: new Date("2026-09-22T12:00:00.000Z"),
		status: "active",
		createdAt: new Date("2026-09-20T10:00:00.000Z"),
		updatedAt: new Date("2026-09-21T10:00:00.000Z"),
		uniqueSignIns: 12,
		scanCount: 18,
		activeQrCode: {
			id: "qr-1",
			eventId: "event-1",
			expiresAt: null,
			revokedAt: null,
			createdAt: new Date("2026-09-21T10:00:00.000Z"),
			updatedAt: new Date("2026-09-21T10:00:00.000Z"),
		},
		...overrides,
	}
}

function mutation(overrides: Record<string, unknown> = {}) {
	return {
		isPending: false,
		mutateAsync: vi.fn(),
		...overrides,
	}
}

function arrange({
	events = [eventRow()],
	create = mutation(),
}: {
	events?: ReturnType<typeof eventRow>[]
	create?: ReturnType<typeof mutation>
} = {}) {
	hooks.useSalesEventsQuery.mockReturnValue({
		data: events,
		isPending: false,
		isError: false,
		error: null,
	})
	hooks.useCreateSalesEventMutation.mockReturnValue(create)
	render(<SalesEventsContent />)
}

describe("SalesEventsContent", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("renders event rows with sign-in summaries and detail links", () => {
		arrange()

		expect(screen.getByRole("heading", { name: "Events" })).toBeInTheDocument()
		expect(screen.getByText("QLegal Roadshow")).toBeInTheDocument()
		expect(screen.getByText("Makati")).toBeInTheDocument()
		expect(screen.getByText("12")).toBeInTheDocument()
		expect(screen.getByText("18")).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /open event/i })).toHaveAttribute(
			"href",
			"/sales/events/event-1"
		)
	})

	it("shows an empty state when no events exist", () => {
		arrange({ events: [] })

		expect(screen.getByText("No events yet")).toBeInTheDocument()
		expect(screen.getByText("Create an event before displaying a QR at your booth.")).toBeInTheDocument()
	})

	it("creates an event from the dialog", async () => {
		const create = mutation({ mutateAsync: vi.fn().mockResolvedValue(eventRow({ id: "event-2" })) })
		arrange({ events: [], create })

		await userEvent.click(screen.getByRole("button", { name: /create event/i }))
		await userEvent.type(screen.getByLabelText("Name"), "Expo Booth")
		await userEvent.type(screen.getByLabelText("Location"), "BGC")
		await userEvent.type(screen.getByLabelText("Description"), "Client acquisition event")
		await userEvent.type(screen.getByLabelText("Start date"), "2026-09-22T10:30")
		await userEvent.type(screen.getByLabelText("End date"), "2026-09-22T12:30")
		await userEvent.click(screen.getByRole("button", { name: "Save event" }))

		await waitFor(() => {
			expect(create.mutateAsync).toHaveBeenCalledWith(
				expect.objectContaining({
					name: "Expo Booth",
					location: "BGC",
					description: "Client acquisition event",
					startsAt: expect.any(Date),
					endsAt: expect.any(Date),
					status: "active",
				})
			)
		})
	})

	it("requires a name before creating an event", async () => {
		const create = mutation({ mutateAsync: vi.fn() })
		arrange({ events: [], create })

		await userEvent.click(screen.getByRole("button", { name: /create event/i }))
		await userEvent.click(screen.getByRole("button", { name: "Save event" }))

		expect(create.mutateAsync).not.toHaveBeenCalled()
		expect(screen.getByRole("alert")).toHaveTextContent("Event name is required")
	})
})
