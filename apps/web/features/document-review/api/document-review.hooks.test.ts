import { renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { useDocumentReviewRequestQuery } from "./document-review.hooks"

const mocks = vi.hoisted(() => ({
	useQuery: vi.fn(),
	refetch: vi.fn(),
}))

vi.mock("@tanstack/react-query", () => ({
	useMutation: vi.fn(),
	useQuery: mocks.useQuery,
	useQueryClient: vi.fn(() => ({
		invalidateQueries: vi.fn(),
	})),
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		documentReviewRequest: {
			get: {
				queryOptions: vi.fn((options?: unknown) => ({
					queryKey: ["orpc", "documentReviewRequest", "get"],
					...((options as Record<string, unknown> | undefined) ?? {}),
				})),
				key: vi.fn(() => ["orpc", "documentReviewRequest", "get"]),
			},
			list: {
				queryOptions: vi.fn((options?: unknown) => ({
					queryKey: ["orpc", "documentReviewRequest", "list"],
					...((options as Record<string, unknown> | undefined) ?? {}),
				})),
				key: vi.fn(() => ["orpc", "documentReviewRequest", "list"]),
			},
			key: vi.fn(() => ["orpc", "documentReviewRequest"]),
		},
	},
	orpcClient: {
		documentReviewRequest: {},
	},
}))

const splitRenSlots: DocumentReviewRequest["sessionSignerSlots"] = [
	{ role: "enp", scheduledAt: "2026-09-10T08:00:00.000Z" },
	{ role: "principal", scheduledAt: "2026-09-10T08:00:00.000Z" },
	{ role: "witness", scheduledAt: "2026-09-12T08:00:00.000Z" },
]

function request(overrides: Partial<DocumentReviewRequest> = {}): DocumentReviewRequest {
	return {
		id: "rev_1",
		status: "open",
		approvedPath: null,
		sessionSignerSlots: [],
		childAppointmentIds: [],
		...overrides,
	} as DocumentReviewRequest
}

function latestQueryOptions() {
	return mocks.useQuery.mock.calls.at(-1)?.[0] as {
		refetchInterval: (query: {
			state: { data?: DocumentReviewRequest; error?: unknown }
		}) => number | false
	}
}

function intervalFor(data: DocumentReviewRequest | undefined, error: unknown = null) {
	return latestQueryOptions().refetchInterval({ state: { data, error } })
}

describe("useDocumentReviewRequestQuery", () => {
	const visibilityDescriptor = Object.getOwnPropertyDescriptor(document, "visibilityState")

	beforeEach(() => {
		mocks.refetch.mockReset()
		mocks.useQuery.mockReset()
		mocks.useQuery.mockImplementation(() => ({
			data: undefined,
			refetch: mocks.refetch,
			isPending: false,
			isError: false,
		}))
		Object.defineProperty(document, "visibilityState", {
			configurable: true,
			get: () => "visible",
		})
	})

	afterEach(() => {
		if (visibilityDescriptor) {
			Object.defineProperty(document, "visibilityState", visibilityDescriptor)
		} else {
			delete (document as { visibilityState?: unknown }).visibilityState
		}
	})

	it("polls every 12s while the review is open or pending", () => {
		renderHook(() => useDocumentReviewRequestQuery("rev_1"))

		expect(intervalFor(request({ status: "open" }))).toBe(12_000)
		expect(intervalFor(request({ status: "pending" }))).toBe(12_000)
	})

	it("keeps the 3s poll for quote_sent and a pending REN split", () => {
		renderHook(() => useDocumentReviewRequestQuery("rev_1"))

		expect(intervalFor(request({ status: "quote_sent" }))).toBe(3_000)
		expect(
			intervalFor(
				request({
					status: "approved",
					approvedPath: "meeting",
					sessionSignerSlots: splitRenSlots,
					childAppointmentIds: [],
				})
			)
		).toBe(3_000)
	})

	it("does not poll other statuses, missing data, or a non-waiting query error", () => {
		renderHook(() => useDocumentReviewRequestQuery("rev_1"))

		expect(intervalFor(undefined)).toBe(false)
		expect(intervalFor(request({ status: "approved", approvedPath: "quicksign" }))).toBe(false)
		expect(
			intervalFor(
				request({
					status: "approved",
					approvedPath: "meeting",
					sessionSignerSlots: splitRenSlots,
					childAppointmentIds: ["apt_child"],
				})
			)
		).toBe(false)
		expect(intervalFor(request({ status: "cancelled" }))).toBe(false)
		expect(intervalFor(request({ status: "rejected" }))).toBe(false)
		expect(intervalFor(request({ status: "cancelled" }), new Error("network"))).toBe(false)
		expect(
			intervalFor(request({ status: "approved", approvedPath: "quicksign" }), new Error("network"))
		).toBe(false)
	})

	it("backs off to 30s on a waiting query error, then resumes the normal interval after recovery", () => {
		renderHook(() => useDocumentReviewRequestQuery("rev_1"))
		const networkError = new Error("network")
		const pendingRenSplit = request({
			status: "approved",
			approvedPath: "meeting",
			sessionSignerSlots: splitRenSlots,
			childAppointmentIds: [],
		})

		expect(intervalFor(request({ status: "open" }), networkError)).toBe(30_000)
		expect(intervalFor(request({ status: "pending" }), networkError)).toBe(30_000)
		expect(intervalFor(request({ status: "quote_sent" }), networkError)).toBe(30_000)
		expect(intervalFor(pendingRenSplit, networkError)).toBe(30_000)
		// First-fetch error has no cached status; still back off so polling can recover.
		expect(intervalFor(undefined, networkError)).toBe(30_000)

		expect(intervalFor(request({ status: "open" }))).toBe(12_000)
		expect(intervalFor(request({ status: "pending" }))).toBe(12_000)
		expect(intervalFor(request({ status: "quote_sent" }))).toBe(3_000)
		expect(intervalFor(pendingRenSplit)).toBe(3_000)
	})

	it("refetches on visibilitychange to visible and on pageshow while waiting", () => {
		mocks.useQuery.mockImplementation(() => ({
			data: request({ status: "open" }),
			refetch: mocks.refetch,
		}))
		const { rerender, unmount } = renderHook(() => useDocumentReviewRequestQuery("rev_1"))

		Object.defineProperty(document, "visibilityState", {
			configurable: true,
			get: () => "hidden",
		})
		document.dispatchEvent(new Event("visibilitychange"))
		expect(mocks.refetch).not.toHaveBeenCalled()

		Object.defineProperty(document, "visibilityState", {
			configurable: true,
			get: () => "visible",
		})
		document.dispatchEvent(new Event("visibilitychange"))
		expect(mocks.refetch).toHaveBeenCalledTimes(1)

		const pageshow = new Event("pageshow")
		Object.defineProperty(pageshow, "persisted", { value: true })
		window.dispatchEvent(pageshow)
		expect(mocks.refetch).toHaveBeenCalledTimes(2)

		mocks.useQuery.mockImplementation(() => ({
			data: request({ status: "pending" }),
			refetch: mocks.refetch,
		}))
		rerender()
		mocks.refetch.mockClear()
		document.dispatchEvent(new Event("visibilitychange"))
		expect(mocks.refetch).toHaveBeenCalledTimes(1)

		mocks.useQuery.mockImplementation(() => ({
			data: request({ status: "quote_sent" }),
			refetch: mocks.refetch,
		}))
		rerender()
		mocks.refetch.mockClear()
		document.dispatchEvent(new Event("visibilitychange"))
		expect(mocks.refetch).toHaveBeenCalledTimes(1)

		unmount()
	})

	it("does not refetch on visibilitychange when the review is not waiting", () => {
		mocks.useQuery.mockImplementation(() => ({
			data: request({ status: "approved", approvedPath: "quicksign" }),
			refetch: mocks.refetch,
		}))
		renderHook(() => useDocumentReviewRequestQuery("rev_1"))

		document.dispatchEvent(new Event("visibilitychange"))
		window.dispatchEvent(new Event("pageshow"))
		expect(mocks.refetch).not.toHaveBeenCalled()
	})
})
