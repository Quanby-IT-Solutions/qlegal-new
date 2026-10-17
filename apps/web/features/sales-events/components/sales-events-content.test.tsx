import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SalesEventsContent } from "./sales-events-content"

const hooks = vi.hoisted(() => ({
	useCreateSalesEventMutation: vi.fn(),
	useDeleteSalesEventMutation: vi.fn(),
	useSalesEventsQuery: vi.fn(),
	useUpdateSalesEventMutation: vi.fn(),
}))

const toast = vi.hoisted(() => ({
	error: vi.fn(),
	success: vi.fn(),
}))

vi.mock("../api/sales-events.hooks", () => hooks)
vi.mock("sonner", () => ({ toast }))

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

function setupUser() {
	return userEvent.setup({ delay: null })
}

async function setFieldValue(
	user: ReturnType<typeof setupUser>,
	element: HTMLElement,
	value: string
) {
	await user.click(element)
	await user.clear(element)
	await user.paste(value)
}

function arrange({
	events = [eventRow()],
	create = mutation(),
	update = mutation(),
	remove = mutation(),
}: {
	events?: ReturnType<typeof eventRow>[]
	create?: ReturnType<typeof mutation>
	update?: ReturnType<typeof mutation>
	remove?: ReturnType<typeof mutation>
} = {}) {
	hooks.useSalesEventsQuery.mockReturnValue({
		data: events,
		isPending: false,
		isError: false,
		error: null,
	})
	hooks.useCreateSalesEventMutation.mockReturnValue(create)
	hooks.useUpdateSalesEventMutation.mockReturnValue(update)
	hooks.useDeleteSalesEventMutation.mockReturnValue(remove)
	render(<SalesEventsContent />)
}

describe("SalesEventsContent", () => {
	beforeEach(() => {
		cleanup()
		vi.clearAllMocks()
		vi.stubGlobal(
			"ResizeObserver",
			class ResizeObserver {
				constructor(private readonly callback: ResizeObserverCallback) {}

				disconnect() {}

				observe(target: Element) {
					this.callback(
						[
							{
								target,
								contentRect: {
									width: 640,
									height: 260,
									x: 0,
									y: 0,
									top: 0,
									right: 640,
									bottom: 260,
									left: 0,
									toJSON: () => ({}),
								},
							} as ResizeObserverEntry,
						],
						this
					)
				}

				unobserve(_target: Element) {}
			}
		)
	})

	afterEach(() => {
		cleanup()
	})

	it("renders comparison chart, event rows, and detail links without a created-events wrapper", () => {
		arrange()

		expect(screen.getByRole("heading", { name: "Events" })).toBeInTheDocument()
		expect(screen.getByText("Event comparison")).toBeInTheDocument()
		expect(screen.getByText("Total sign-ins")).toBeInTheDocument()
		expect(screen.getByTestId("total-sign-ins")).toHaveTextContent("12")
		expect(screen.queryByText("Created events")).toBeNull()
		expect(screen.getByRole("heading", { level: 2, name: "QLegal Roadshow" })).toBeInTheDocument()
		expect(screen.getByText("Makati")).toBeInTheDocument()
		expect(screen.getByRole("list", { name: "Event comparison by sign-ins" })).toHaveTextContent(
			"QLegal Roadshow: 12 sign-ins"
		)
		expect(screen.getByRole("list", { name: "Event comparison by sign-ins" })).toHaveTextContent(
			"Total across all events: 12 sign-ins"
		)
		expect(screen.getByRole("link", { name: /^open$/i })).toHaveAttribute(
			"href",
			"/sales/events/event-1"
		)
		expect(screen.getByRole("button", { name: /^edit$/i })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /^delete$/i })).toBeInTheDocument()
	})

	it("shows an empty state when no events exist", () => {
		arrange({ events: [] })

		expect(screen.getByText("No events yet")).toBeInTheDocument()
		expect(
			screen.getByText("Create an event before displaying a QR at your booth.")
		).toBeInTheDocument()
		expect(screen.getByText("Create events to compare attendance.")).toBeInTheDocument()
	})

	it("creates an event from the dialog with a date range", async () => {
		const user = setupUser()
		const create = mutation({ mutateAsync: vi.fn().mockResolvedValue(eventRow({ id: "event-2" })) })
		arrange({ events: [], create })

		await user.click(screen.getByRole("button", { name: /create event/i }))

		const dialog = screen.getByRole("dialog")
		expect(within(dialog).getByRole("heading", { name: "New event" })).toBeInTheDocument()

		await setFieldValue(user, within(dialog).getByLabelText("Name"), "Expo Booth")
		await setFieldValue(user, within(dialog).getByLabelText("Location"), "BGC")
		await setFieldValue(user, within(dialog).getByLabelText("Description"), "Client acquisition event")

		const dayButtons = within(dialog)
			.getAllByRole("button")
			.filter(button => /^\d+$/.test(button.textContent?.trim() ?? ""))
		expect(dayButtons.length).toBeGreaterThanOrEqual(2)
		await user.click(dayButtons[0]!)
		await user.click(dayButtons[2] ?? dayButtons[1]!)

		await user.click(within(dialog).getByRole("button", { name: "Save event" }))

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

	it("edits an event from the row action", async () => {
		const user = setupUser()
		const update = mutation({
			mutateAsync: vi.fn().mockResolvedValue(eventRow({ name: "Updated Roadshow" })),
		})
		arrange({ update })

		await user.click(screen.getByRole("button", { name: /^edit$/i }))
		const dialog = screen.getByRole("dialog")
		expect(within(dialog).getByRole("heading", { name: "Edit event" })).toBeInTheDocument()
		expect(within(dialog).getByLabelText("Name")).toHaveValue("QLegal Roadshow")

		await setFieldValue(user, within(dialog).getByLabelText("Name"), "Updated Roadshow")
		await user.click(within(dialog).getByRole("button", { name: "Save changes" }))

		await waitFor(() => {
			expect(update.mutateAsync).toHaveBeenCalledWith(
				expect.objectContaining({
					id: "event-1",
					name: "Updated Roadshow",
				})
			)
		})
	})

	it("deletes an event after confirmation", async () => {
		const user = setupUser()
		const remove = mutation({
			mutateAsync: vi.fn().mockResolvedValue({ id: "event-1", deleted: true }),
		})
		arrange({ remove })

		await user.click(screen.getByRole("button", { name: /^delete$/i }))
		expect(screen.getByRole("heading", { name: "Delete event?" })).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Delete event" }))

		await waitFor(() => {
			expect(remove.mutateAsync).toHaveBeenCalledWith({ id: "event-1" })
		})
		expect(toast.success).toHaveBeenCalledWith("Event deleted")
	})

	it("requires a name before creating an event", async () => {
		const user = setupUser()
		const create = mutation({ mutateAsync: vi.fn() })
		arrange({ events: [], create })

		await user.click(screen.getByRole("button", { name: /create event/i }))
		await user.click(screen.getByRole("button", { name: "Save event" }))

		expect(create.mutateAsync).not.toHaveBeenCalled()
		expect(toast.error).toHaveBeenCalledWith("Event name is required")
		expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true")
		expect(screen.getByText("Name")).toHaveClass("text-destructive")
	})
})
