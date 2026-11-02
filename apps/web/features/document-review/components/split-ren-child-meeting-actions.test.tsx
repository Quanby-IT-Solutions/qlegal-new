import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { SplitRenChildMeetingActions } from "./split-ren-child-meeting-actions"

const appointmentById = new Map<string, Appointment>()

vi.mock("@tanstack/react-query", async () => {
	const actual =
		await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query")
	return {
		...actual,
		useQueries: ({ queries }: { queries: Array<{ queryKey?: unknown }> }) =>
			queries.map((_q, index) => {
				const ids = ["apt_child_1", "apt_child_2"]
				return {
					data: appointmentById.get(ids[index]!),
					refetch: vi.fn(),
				}
			}),
	}
})

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		appointment: {
			get: {
				queryOptions: ({ input }: { input: { id: string } }) => ({
					queryKey: ["appointment", input.id],
					queryFn: async () => appointmentById.get(input.id) ?? null,
				}),
				key: ({ input }: { input: { id: string } }) => ["appointment", input.id],
			},
		},
	},
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn(() => () => {}),
}))

describe("SplitRenChildMeetingActions", () => {
	beforeEach(() => {
		appointmentById.clear()
	})

	it("shows Start Client/Witness meeting when each child window is open", () => {
		appointmentById.set("apt_child_1", {
			id: "apt_child_1",
			status: "confirmed",
			canStart: true,
			canRejoin: false,
		} as Appointment)
		appointmentById.set("apt_child_2", {
			id: "apt_child_2",
			status: "confirmed",
			canStart: true,
			canRejoin: false,
		} as Appointment)

		const client = new QueryClient()
		render(
			<QueryClientProvider client={client}>
				<SplitRenChildMeetingActions
					childAppointmentIds={["apt_child_1", "apt_child_2"]}
					slots={[
						{ role: "enp", scheduledAt: "2026-09-10T08:00:00.000Z" },
						{ role: "principal", scheduledAt: "2026-09-10T08:00:00.000Z" },
						{ role: "witness", scheduledAt: "2026-09-12T08:00:00.000Z" },
					]}
					viewerIsEnp
				/>
			</QueryClientProvider>
		)

		expect(screen.getByRole("link", { name: "Start Client meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_child_1/lobby"
		)
		expect(screen.getByRole("link", { name: "Start Witness 1 meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_child_2/lobby"
		)
	})

	it("disables Start and shows Prepare lobby outside the window", () => {
		appointmentById.set("apt_child_1", {
			id: "apt_child_1",
			status: "confirmed",
			canStart: false,
			canRejoin: false,
		} as Appointment)

		const client = new QueryClient()
		render(
			<QueryClientProvider client={client}>
				<SplitRenChildMeetingActions
					childAppointmentIds={["apt_child_1"]}
					slots={[
						{ role: "enp", scheduledAt: "2026-09-10T08:00:00.000Z" },
						{ role: "principal", scheduledAt: "2026-09-10T08:00:00.000Z" },
					]}
					viewerIsEnp
				/>
			</QueryClientProvider>
		)

		expect(screen.getByRole("button", { name: "Start Client meeting" })).toBeDisabled()
		expect(screen.getByRole("link", { name: "Prepare lobby" })).toHaveAttribute(
			"href",
			"/appointments/apt_child_1/lobby"
		)
	})

	it("lets the booking client start only their own meeting and shows others' status", () => {
		const clientAt = "2026-09-10T08:00:00.000Z"
		const witnessAt = "2026-09-12T08:00:00.000Z"
		appointmentById.set("apt_child_1", {
			id: "apt_child_1",
			status: "confirmed",
			canStart: true,
			canRejoin: false,
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: clientAt },
				{ role: "principal", scheduledAt: clientAt },
			],
		} as Appointment)
		appointmentById.set("apt_child_2", {
			id: "apt_child_2",
			status: "confirmed",
			canStart: true,
			canRejoin: false,
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: witnessAt },
				{ role: "witness", scheduledAt: witnessAt },
			],
		} as Appointment)

		const client = new QueryClient()
		render(
			<QueryClientProvider client={client}>
				<SplitRenChildMeetingActions
					childAppointmentIds={["apt_child_1", "apt_child_2"]}
					slots={[
						{ role: "enp", scheduledAt: witnessAt },
						{ role: "principal", scheduledAt: clientAt },
						{ role: "witness", scheduledAt: witnessAt },
					]}
					viewerIsEnp={false}
				/>
			</QueryClientProvider>
		)

		expect(screen.getByRole("link", { name: "Start Client meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_child_1/lobby"
		)
		expect(screen.queryByRole("link", { name: "Start Witness 1 meeting" })).not.toBeInTheDocument()
		expect(screen.getByText("Not signed yet")).toBeVisible()
	})
})
