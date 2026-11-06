import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"

import {
	isIenProjectCancelled,
	refreshQueriesAfterIenCancel,
	resetCancelledIenProjects,
} from "./refresh-after-ien-cancel"

vi.mock("@/services/orpc/client", () => {
	const node = (path: string[]) => ({ key: () => [path] })
	return {
		orpc: {
			quicksign: Object.assign(node(["quicksign"]), {
				get: node(["quicksign", "get"]),
				listInPersonSessions: node(["quicksign", "listInPersonSessions"]),
			}),
			appointment: node(["appointment"]),
			documentReviewRequest: node(["documentReviewRequest"]),
		},
	}
})

const PROJECT = "840e4af6-9752-4869-83b1-293197c3000c"

describe("refreshQueriesAfterIenCancel", () => {
	it("drops the cancelled project detail instead of refetching it (no 409) and refreshes lists", async () => {
		const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
		const detailKey = [["quicksign", "get"], { input: { id: PROJECT } }]
		const getFn = vi.fn().mockRejectedValue(Object.assign(new Error("cancelled"), { status: 409 }))
		const listFn = vi.fn().mockResolvedValue([])
		const reviewsFn = vi.fn().mockResolvedValue([])
		const apptFn = vi.fn().mockResolvedValue([])
		qc.setQueryData(detailKey, { id: PROJECT, status: "pending_signatures" })
		// Active observers so invalidation would refetch them.
		const observers = [
			[[["quicksign", "listInPersonSessions"]], listFn],
			[[["documentReviewRequest"], { input: {} }], reviewsFn],
			[[["appointment"], { input: {} }], apptFn],
			[detailKey, getFn],
		] as const
		const subs = observers.map(([queryKey, queryFn]) =>
			new QueryObserver(qc, {
				queryKey: queryKey as unknown[],
				queryFn,
				staleTime: Infinity,
			}).subscribe(() => {})
		)
		await new Promise(r => setTimeout(r, 0))
		getFn.mockClear()
		listFn.mockClear()
		reviewsFn.mockClear()
		apptFn.mockClear()

		await refreshQueriesAfterIenCancel(qc)

		expect(getFn).not.toHaveBeenCalled()
		expect(qc.getQueryData(detailKey)).toBeUndefined()
		expect(listFn).toHaveBeenCalledTimes(1)
		expect(reviewsFn).toHaveBeenCalledTimes(1)
		expect(apptFn).toHaveBeenCalledTimes(1)
		subs.forEach(u => u())
	})

	it.each([
		["paid POST appointment cancel", { appointmentId: "ien-cancel-list-apt-paid" }],
		["zero-fee DELETE project cancel", { projectId: "ien-cancel-list-project-paid" }],
	])(
		"%s: a re-rendered project query does not GET the cancelled project (QA 409)",
		async (_l, target) => {
			resetCancelledIenProjects()
			const id = "ien-cancel-list-project-paid"
			const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
			const detailKey = [["quicksign", "get"], { input: { id } }]
			qc.setQueryData(detailKey, { id, appointmentId: "ien-cancel-list-apt-paid" })
			const getFn = vi
				.fn()
				.mockRejectedValue(Object.assign(new Error("cancelled"), { status: 409 }))

			await refreshQueriesAfterIenCancel(qc, target)

			// React re-renders /ien-session after the list invalidation: same hook, fresh query.
			const observer = new QueryObserver(qc, {
				queryKey: detailKey,
				queryFn: getFn,
				enabled: !isIenProjectCancelled(id),
			})
			const unsub = observer.subscribe(() => {})
			await new Promise(r => setTimeout(r, 0))
			expect(isIenProjectCancelled(id)).toBe(true)
			expect(getFn).not.toHaveBeenCalled()
			unsub()
		}
	)
})
