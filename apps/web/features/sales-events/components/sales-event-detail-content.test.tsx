import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SalesEventDetailContent } from "./sales-event-detail-content"

const hooks = vi.hoisted(() => ({
	useCreateSalesEventQrMutation: vi.fn(),
	useRevokeSalesEventQrMutation: vi.fn(),
	useSalesEventQuery: vi.fn(),
	useSalesEventStatsQuery: vi.fn(),
	useUpdateSalesEventMutation: vi.fn(),
}))

vi.mock("../api/sales-events.hooks", () => hooks)
vi.mock("qrcode", () => ({
	default: {
		toCanvas: vi.fn().mockResolvedValue(undefined),
		toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,qr"),
	},
}))

function eventDetail(overrides: Record<string, unknown> = {}) {
	return {
		id: "event-1",
		name: "QLegal Roadshow",
		description: "September sales booth",
		location: "Makati",
		startsAt: new Date("2026-09-22T10:00:00.000Z"),
		endsAt: new Date("2026-09-22T12:00:00.000Z"),
		status: "active",
		createdByUserId: "sales-1",
		updatedByUserId: null,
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

function stats(overrides: Record<string, unknown> = {}) {
	return {
		eventId: "event-1",
		uniqueSignIns: 12,
		scanCount: 18,
		todaySignIns: 5,
		last24HourSignIns: 7,
		scanToUniqueRate: 66.67,
		buckets: [
			{
				label: "10 AM",
				startedAt: new Date("2026-09-22T10:00:00.000Z"),
				uniqueSignIns: 4,
				scanCount: 6,
			},
		],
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
	event = eventDetail(),
	statData = stats(),
	createQr = mutation(),
	revokeQr = mutation(),
	update = mutation(),
}: {
	event?: ReturnType<typeof eventDetail> | null
	statData?: ReturnType<typeof stats> | null
	createQr?: ReturnType<typeof mutation>
	revokeQr?: ReturnType<typeof mutation>
	update?: ReturnType<typeof mutation>
} = {}) {
	hooks.useSalesEventQuery.mockReturnValue({
		data: event,
		isPending: false,
		isError: false,
		error: null,
	})
	hooks.useSalesEventStatsQuery.mockReturnValue({
		data: statData,
		isPending: false,
		isError: false,
		error: null,
	})
	hooks.useCreateSalesEventQrMutation.mockReturnValue(createQr)
	hooks.useRevokeSalesEventQrMutation.mockReturnValue(revokeQr)
	hooks.useUpdateSalesEventMutation.mockReturnValue(update)
	render(<SalesEventDetailContent eventId="event-1" />)
}

describe("SalesEventDetailContent", () => {
	beforeEach(() => {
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
		Object.assign(navigator, {
			clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
		})
	})

	it("renders event metadata, summary cards, and sign-in chart", () => {
		arrange()

		expect(screen.getByRole("heading", { name: "QLegal Roadshow" })).toBeInTheDocument()
		expect(screen.getByText("September sales booth")).toBeInTheDocument()
		expect(screen.getByLabelText("Event status")).toHaveValue("active")
		expect(screen.getByText("Unique sign-ins")).toBeInTheDocument()
		expect(screen.getByText("Total scans")).toBeInTheDocument()
		expect(screen.getByText("Today")).toBeInTheDocument()
		expect(screen.getByText("Last 24h")).toBeInTheDocument()
		expect(screen.getByText("66.67%")).toBeInTheDocument()
		expect(screen.getByRole("list", { name: "Event sign-ins by time bucket" })).toHaveTextContent(
			"10 AM: 4 unique, 6 scans"
		)
	})

	it("generates a QR code and exposes copy/download actions for the one-time URL", async () => {
		const createQr = mutation({
			mutateAsync: vi.fn().mockResolvedValue({
				eventId: "event-1",
				qrCodeId: "qr-2",
				url: "https://stg-qlegal.quanbyit.com/event/raw-token",
				expiresAt: null,
			}),
		})
		arrange({ event: eventDetail({ activeQrCode: null }), createQr })

		await userEvent.click(screen.getByRole("button", { name: "Generate QR" }))

		expect(createQr.mutateAsync).toHaveBeenCalledWith({ id: "event-1" })
		expect(await screen.findByDisplayValue("https://stg-qlegal.quanbyit.com/event/raw-token")).toBeInTheDocument()
		await userEvent.click(screen.getByRole("button", { name: "Copy link" }))
		await waitFor(() => {
			expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
				"https://stg-qlegal.quanbyit.com/event/raw-token"
			)
		})
		expect(screen.getByRole("button", { name: "Download QR" })).toBeEnabled()
	})

	it("revokes active QR codes and disables QR actions for ended events", async () => {
		const revokeQr = mutation({ mutateAsync: vi.fn().mockResolvedValue({ eventId: "event-1", revoked: true }) })
		arrange({ revokeQr })

		await userEvent.click(screen.getByRole("button", { name: "Revoke QR" }))
		expect(revokeQr.mutateAsync).toHaveBeenCalledWith({ id: "event-1" })

		vi.clearAllMocks()
		cleanup()
		arrange({ event: eventDetail({ status: "ended" }) })
		expect(screen.getByRole("button", { name: "Regenerate QR" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Revoke QR" })).toBeDisabled()
	})

	it("shows an empty chart state when there are no time buckets", () => {
		arrange({ statData: stats({ buckets: [] }) })

		expect(screen.getByText("No sign-ins yet")).toBeInTheDocument()
	})
})
