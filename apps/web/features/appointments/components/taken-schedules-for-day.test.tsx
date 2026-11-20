/// <reference types="@testing-library/jest-dom" />

import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TakenSchedulesForDay } from "./taken-schedules-for-day"

const useMyEnpBusyHoldsQuery = vi.fn()
const useEnpBusyHoldsQuery = vi.fn()

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useMyEnpBusyHoldsQuery: (...args: unknown[]) => useMyEnpBusyHoldsQuery(...args),
	useEnpBusyHoldsQuery: (...args: unknown[]) => useEnpBusyHoldsQuery(...args),
}))

vi.mock("@/core/lib/manila-date-bounds", async importOriginal => {
	const actual = await importOriginal<typeof import("@/core/lib/manila-date-bounds")>()
	return {
		...actual,
		manilaTodayKey: () => "2026-11-19",
	}
})

describe("TakenSchedulesForDay", () => {
	beforeEach(() => {
		useMyEnpBusyHoldsQuery.mockReturnValue({
			data: undefined,
			isPending: false,
			isError: false,
			refetch: vi.fn(),
		})
		useEnpBusyHoldsQuery.mockReturnValue({
			data: undefined,
			isPending: false,
			isError: false,
			refetch: vi.fn(),
		})
	})

	afterEach(() => {
		vi.clearAllMocks()
	})

	it("lists taken ranges for the selected day and warns on overlap", () => {
		useMyEnpBusyHoldsQuery.mockReturnValue({
			data: {
				date: "2026-11-17",
				timeZone: "Asia/Manila",
				holds: [
					{
						start: "2026-11-16T17:00:00.000Z",
						end: "2026-11-16T18:00:00.000Z",
					},
				],
			},
			isPending: false,
			isError: false,
			refetch: vi.fn(),
		})

		render(
			<TakenSchedulesForDay
				scheduledAt="2026-11-16T17:30:00.000Z"
				sessionMode="remote"
				excludeReviewId="rev_1"
			/>
		)

		expect(useMyEnpBusyHoldsQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				date: "2026-11-17",
				sessionMode: "remote",
				excludeReviewId: "rev_1",
				enabled: true,
			})
		)
		expect(useEnpBusyHoldsQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enabled: false,
			})
		)
		expect(screen.getByText("Taken on this day")).toBeInTheDocument()
		expect(screen.getByText(/1:00/i)).toBeInTheDocument()
		expect(screen.getByText(/overlaps a scheduled appointment/i)).toBeInTheDocument()
	})

	it("refetches a different day when the scheduled date changes", () => {
		useMyEnpBusyHoldsQuery.mockReturnValue({
			data: {
				date: "2026-11-18",
				timeZone: "Asia/Manila",
				holds: [],
			},
			isPending: false,
			isError: false,
			refetch: vi.fn(),
		})

		const { rerender } = render(
			<TakenSchedulesForDay scheduledAt="2026-11-16T17:30:00.000Z" />
		)
		expect(useMyEnpBusyHoldsQuery).toHaveBeenLastCalledWith(
			expect.objectContaining({ date: "2026-11-17" })
		)

		rerender(<TakenSchedulesForDay scheduledAt="2026-11-17T17:30:00.000Z" />)
		expect(useMyEnpBusyHoldsQuery).toHaveBeenLastCalledWith(
			expect.objectContaining({ date: "2026-11-18" })
		)
		expect(screen.getByText("No appointment scheduled on this day.")).toBeInTheDocument()
	})

	it("defaults to Manila today when scheduledAt is empty", () => {
		useEnpBusyHoldsQuery.mockReturnValue({
			data: {
				date: "2026-11-19",
				timeZone: "Asia/Manila",
				holds: [],
			},
			isPending: false,
			isError: false,
			refetch: vi.fn(),
		})

		render(<TakenSchedulesForDay scheduledAt={null} enpId="enp_1" inviteToken="invite-token" />)

		expect(useEnpBusyHoldsQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enpId: "enp_1",
				inviteToken: "invite-token",
				date: "2026-11-19",
				enabled: true,
			})
		)
		expect(useMyEnpBusyHoldsQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enabled: false,
			})
		)
		expect(screen.getByText("Taken on this day")).toBeInTheDocument()
		expect(screen.getByText("No appointment scheduled on this day.")).toBeInTheDocument()
		expect(screen.queryByRole("alert")).not.toBeInTheDocument()
	})

	it("uses client busy holds when only enpId is set (directory lock)", () => {
		useEnpBusyHoldsQuery.mockReturnValue({
			data: {
				date: "2026-11-17",
				timeZone: "Asia/Manila",
				holds: [
					{
						start: "2026-11-16T17:00:00.000Z",
						end: "2026-11-16T18:00:00.000Z",
					},
				],
			},
			isPending: false,
			isError: false,
			refetch: vi.fn(),
		})

		render(
			<TakenSchedulesForDay
				scheduledAt="2026-11-16T17:30:00.000Z"
				sessionMode="remote"
				enpId="enp_1"
			/>
		)

		expect(useEnpBusyHoldsQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enpId: "enp_1",
				date: "2026-11-17",
				sessionMode: "remote",
				enabled: true,
			})
		)
		expect(useMyEnpBusyHoldsQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enabled: false,
			})
		)
		expect(screen.getByText("Taken on this day")).toBeInTheDocument()
		expect(screen.getByText(/overlaps a scheduled appointment/i)).toBeInTheDocument()
	})

	it("uses invite-gated holds when enpId and inviteToken are set", () => {
		useEnpBusyHoldsQuery.mockReturnValue({
			data: {
				date: "2026-11-17",
				timeZone: "Asia/Manila",
				holds: [
					{
						start: "2026-11-16T17:00:00.000Z",
						end: "2026-11-16T18:00:00.000Z",
					},
				],
			},
			isPending: false,
			isError: false,
			refetch: vi.fn(),
		})

		render(
			<TakenSchedulesForDay
				scheduledAt="2026-11-16T17:30:00.000Z"
				sessionMode="remote"
				enpId="enp_1"
				inviteToken="invite-token"
				holdMinutes={60}
			/>
		)

		expect(useEnpBusyHoldsQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enpId: "enp_1",
				inviteToken: "invite-token",
				date: "2026-11-17",
				sessionMode: "remote",
				enabled: true,
			})
		)
		expect(useMyEnpBusyHoldsQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enabled: false,
			})
		)
		expect(screen.getByText("Taken on this day")).toBeInTheDocument()
		expect(screen.getByText(/overlaps a scheduled appointment/i)).toBeInTheDocument()
	})
})
