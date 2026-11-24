import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useCancelAppointmentMutation } from "@/features/appointments/api/appointments.hooks"

import {
	isIenProjectCancelled,
	isIenProjectFetchBlocked,
	resetCancelledIenProjects,
} from "../lib/refresh-after-ien-cancel"
import {
	useCancelInPersonQuicksignSessionMutation,
	useQuicksignProjectQuery,
} from "./quicksign.hooks"

const transport = vi.hoisted(() => ({ get: vi.fn(), cancel: vi.fn() }))
vi.mock("@/services/orpc/client", () => {
	const node = (path: string[]) => ({
		key: (options?: { input: unknown }) => [path, ...(options ? [{ input: options.input }] : [])],
	})
	return {
		orpc: {
			quicksign: Object.assign(node(["quicksign"]), {
				get: {
					...node(["quicksign", "get"]),
					queryOptions: ({ input }: { input: { id: string } }) => ({
						queryKey: [["quicksign", "get"], { input }],
						queryFn: ({ signal }: { signal: AbortSignal }) => transport.get(input.id, signal),
					}),
				},
			}),
			appointment: Object.assign(node(["appointment"]), {
				listPendingPrincipalIenQuicksign: node(["appointment", "listPendingPrincipalIenQuicksign"]),
			}),
			documentReviewRequest: node(["documentReviewRequest"]),
		},
		orpcClient: {
			quicksign: { cancelInPersonSession: (input: unknown) => transport.cancel(input) },
			appointment: { cancelAppointment: (input: unknown) => transport.cancel(input) },
		},
	}
})
vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({ useAuthProfileMeQuery: vi.fn() }))
vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn(),
	useQlegalSocketConnected: vi.fn(),
}))
vi.mock("@/core/hooks/use-tlpe-payment-return", () => ({ useTlpePaymentReturnRefetch: vi.fn() }))
vi.mock("@/features/realtime/hooks/use-refetch-on-socket-reconnect", () => ({
	useRefetchOnSocketReconnect: vi.fn(),
}))

const ID = "live-ien-project"
const APPOINTMENT = "live-ien-appointment"
const detailKey = (id = ID) => [["quicksign", "get"], { input: { id } }]
const data = { id: ID, appointmentId: APPOINTMENT, status: "pending_signatures" }
function deferred<T>() {
	let resolve!: (value: T) => void
	let reject!: (error: unknown) => void
	const promise = new Promise<T>((yes, no) => {
		resolve = yes
		reject = no
	})
	return { promise, resolve, reject }
}

let qc: QueryClient
beforeEach(() => {
	resetCancelledIenProjects()
	vi.clearAllMocks()
	qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
	qc.setQueryData(detailKey(), data)
	transport.get.mockResolvedValue(data)
})
afterEach(() => {
	cleanup()
	qc.clear()
	vi.useRealTimers()
})
function wrapper({ children }: { children: React.ReactNode }) {
	return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

// These mount the REAL project query and BOTH real mutation hooks. No lifecycle callbacks,
// enabled checks, cancelQueries or transport guards are mocked. Keep the observer mounted
// through the destructive response, list invalidations, React commits and polling ticks.
describe.each(["paid", "zero"] as const)("%s IEN cancellation live query", path => {
	function useSession() {
		const project = useQuicksignProjectQuery(ID)
		const paid = useCancelAppointmentMutation()
		const zero = useCancelInPersonQuicksignSessionMutation()
		return {
			project,
			cancel: () =>
				path === "paid"
					? paid.mutateAsync({ id: APPOINTMENT, reason: "testing" })
					: zero.mutateAsync({ id: ID, reason: "testing", reasonCode: "other" }),
		}
	}

	it("blocks stale enabled observers and explicit refetch before success, after success, rerender and remount", async () => {
		vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
		const response = deferred<{ status: string }>()
		transport.cancel.mockImplementation(() => response.promise)
		const mounted = renderHook(useSession, { wrapper })
		const staleRefetch = mounted.result.current.project.refetch
		let cancellation!: Promise<unknown>
		await act(async () => {
			cancellation = mounted.result.current.cancel()
			await new Promise(resolve => setTimeout(resolve, 0))
		})
		expect(transport.cancel).toHaveBeenCalledTimes(1)
		expect(isIenProjectFetchBlocked(ID)).toBe(true)
		expect(isIenProjectCancelled(ID)).toBe(false)
		// Simulate a websocket/list invalidation BEFORE the cancel response/onSuccess.
		await act(async () => {
			await qc.invalidateQueries({ queryKey: [["quicksign"]] })
			await staleRefetch()
		})
		expect(transport.get).not.toHaveBeenCalled()
		await act(async () => {
			response.resolve({ status: "cancelled" })
			await cancellation
		})
		expect(isIenProjectCancelled(ID)).toBe(true)
		// Explicit refetch bypasses enabled in TanStack Query; this used to GET 409.
		await act(async () => {
			await staleRefetch()
			await qc.invalidateQueries({ queryKey: [["quicksign"]] })
		})
		mounted.rerender()
		await act(async () => {
			await vi.advanceTimersByTimeAsync(31_000)
		})
		vi.useRealTimers()
		expect(transport.get).not.toHaveBeenCalled()
		expect(mounted.result.current.project.isFetching).toBe(false)
		expect(mounted.result.current.project.isError).toBe(false)
		mounted.unmount()
		const remounted = renderHook(useSession, { wrapper })
		await act(async () => {
			await remounted.result.current.project.refetch()
		})
		expect(transport.get).not.toHaveBeenCalled()
	})

	it("does not GET immediately after successful cancel when a mounted child explicitly refetches", async () => {
		transport.cancel.mockResolvedValue({ status: "cancelled" })
		const mounted = renderHook(useSession, { wrapper })
		const childRefetch = mounted.result.current.project.refetch
		await act(async () => {
			await mounted.result.current.cancel()
		})
		// Mirrors IenReviewDocumentCard effects: projectQ.refetch() ignores enabled:false.
		await act(async () => {
			await childRefetch()
		})
		expect(transport.get).not.toHaveBeenCalled()
	})

	it("aborts and settles an in-flight GET BEFORE sending cancel; no post-cancel request starts", async () => {
		let getSignal!: AbortSignal
		transport.get.mockImplementation((_id: string, signal: AbortSignal) => {
			getSignal = signal
			return new Promise((_resolve, reject) => {
				signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")))
			})
		})
		transport.cancel.mockImplementation(async () => {
			expect(getSignal.aborted).toBe(true)
			return { status: "cancelled" }
		})
		const mounted = renderHook(useSession, { wrapper })
		let read!: Promise<unknown>
		act(() => {
			read = mounted.result.current.project.refetch()
		})
		await waitFor(() => expect(transport.get).toHaveBeenCalledTimes(1))
		await act(async () => {
			await mounted.result.current.cancel()
			await read
		})
		await act(async () => {
			await mounted.result.current.project.refetch()
		})
		expect(transport.cancel).toHaveBeenCalledTimes(1)
		expect(transport.get).toHaveBeenCalledTimes(1) // ONLY the pre-cancel GET, aborted
		expect(mounted.result.current.project.isFetching).toBe(false)
	})

	it("does not evict or block another live project during cancellation", async () => {
		const otherId = "another-ien-project"
		const otherData = { id: otherId, appointmentId: "another-appointment" }
		qc.setQueryData(detailKey(otherId), otherData)
		const other = renderHook(() => useQuicksignProjectQuery(otherId), { wrapper })
		const otherQuery = qc.getQueryCache().find({ queryKey: detailKey(otherId) })
		transport.cancel.mockResolvedValue({ status: "cancelled" })
		const mounted = renderHook(useSession, { wrapper })
		await act(async () => {
			await mounted.result.current.cancel()
		})
		expect(qc.getQueryCache().find({ queryKey: detailKey(otherId) })).toBe(otherQuery)
		expect(isIenProjectFetchBlocked(otherId)).toBe(false)
		transport.get.mockResolvedValue(otherData)
		await act(async () => {
			await other.result.current.refetch()
		})
		expect(transport.get).toHaveBeenCalledTimes(1)
		expect(transport.get).toHaveBeenCalledWith(otherId, expect.any(AbortSignal))
	})

	it("resumes the real polling timer after a failed cancel", async () => {
		vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
		transport.cancel.mockRejectedValueOnce(new Error("network failure"))
		const mounted = renderHook(useSession, { wrapper })
		await act(async () => {
			await expect(mounted.result.current.cancel()).rejects.toThrow("network failure")
			await new Promise(resolve => setTimeout(resolve, 0))
		})
		expect(transport.get).toHaveBeenCalledTimes(1) // rollback refresh
		transport.get.mockClear()
		await act(async () => {
			await vi.advanceTimersByTimeAsync(16_000)
		})
		expect(transport.get).toHaveBeenCalledTimes(1) // polling is not left disabled
	})

	it("releases the pending barrier on rejection and allows retry/read without false cancellation", async () => {
		transport.cancel.mockRejectedValueOnce(new Error("network failure"))
		const mounted = renderHook(useSession, { wrapper })
		await act(async () => {
			await expect(mounted.result.current.cancel()).rejects.toThrow("network failure")
		})
		expect(isIenProjectFetchBlocked(ID)).toBe(false)
		expect(isIenProjectCancelled(ID)).toBe(false)
		await waitFor(() => expect(transport.get).toHaveBeenCalledTimes(1))
		transport.get.mockClear()
		await act(async () => {
			await mounted.result.current.project.refetch()
		})
		expect(transport.get).toHaveBeenCalledTimes(1)
		transport.cancel.mockResolvedValueOnce({ status: "cancelled" })
		await act(async () => {
			await mounted.result.current.cancel()
		})
		expect(isIenProjectCancelled(ID)).toBe(true)
	})
})
