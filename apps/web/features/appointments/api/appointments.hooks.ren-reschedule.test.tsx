import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { useRescheduleRenSignerSlotsMutation } from "./appointments.hooks"

const mocks = vi.hoisted(() => ({
	rescheduleRenSignerSlots: vi.fn(),
	appointmentKey: vi.fn(() => ["appointment"] as const),
	appointmentGetQueryKey: vi.fn(({ input }: { input: { id: string } }) => [
		"appointment",
		"get",
		input.id,
	]),
	documentReviewRequestKey: vi.fn(() => ["documentReviewRequest"] as const),
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		appointment: {
			rescheduleRenSignerSlots: mocks.rescheduleRenSignerSlots,
		},
	},
	orpc: {
		appointment: {
			key: mocks.appointmentKey,
			get: {
				queryKey: mocks.appointmentGetQueryKey,
			},
		},
		documentReviewRequest: {
			key: mocks.documentReviewRequestKey,
		},
	},
}))

vi.mock("@/core/hooks/use-tlpe-payment-return", () => ({
	useTlpePaymentReturnRefetch: () => undefined,
}))

vi.mock("@/services/ws/ws-client", () => ({
	useQlegalSocketConnected: () => false,
}))

function createWrapper(queryClient: QueryClient) {
	return function Wrapper({ children }: { children: React.ReactNode }) {
		return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
	}
}

describe("useRescheduleRenSignerSlotsMutation", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("invalidates parent and each child appointment query after success", async () => {
		const queryClient = new QueryClient({
			defaultOptions: {
				mutations: { retry: false },
				queries: { retry: false },
			},
		})
		const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries")

		const returned: Partial<Appointment> = {
			id: "apt_parent",
			childAppointmentIds: ["apt_child_1", "apt_child_2"],
		}
		mocks.rescheduleRenSignerSlots.mockResolvedValue(returned)

		const { result } = renderHook(() => useRescheduleRenSignerSlotsMutation(), {
			wrapper: createWrapper(queryClient),
		})

		await result.current.mutateAsync({
			id: "apt_parent",
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: "2026-09-12T08:00:00.000Z" },
				{ role: "principal", scheduledAt: "2026-09-11T08:00:00.000Z" },
				{ role: "witness", scheduledAt: "2026-09-12T08:00:00.000Z" },
			],
		})

		await waitFor(() => {
			expect(invalidateSpy).toHaveBeenCalled()
		})

		expect(mocks.appointmentGetQueryKey).toHaveBeenCalledWith({ input: { id: "apt_parent" } })
		expect(mocks.appointmentGetQueryKey).toHaveBeenCalledWith({ input: { id: "apt_child_1" } })
		expect(mocks.appointmentGetQueryKey).toHaveBeenCalledWith({ input: { id: "apt_child_2" } })

		const invalidatedKeys = invalidateSpy.mock.calls
			.map(call => call[0]?.queryKey)
			.filter(Boolean)
		expect(invalidatedKeys).toContainEqual(["appointment", "get", "apt_parent"])
		expect(invalidatedKeys).toContainEqual(["appointment", "get", "apt_child_1"])
		expect(invalidatedKeys).toContainEqual(["appointment", "get", "apt_child_2"])
	})
})
