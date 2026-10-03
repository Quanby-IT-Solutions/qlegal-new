import { render, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { IdentityRealtimeSync } from "./identity-realtime-sync"

const ME_KEY = ["orpc", "authProfile", "me"]
const BOOTSTRAP_KEY = ["orpc", "authProfile", "bootstrap"]

const mocks = vi.hoisted(() => ({
	invalidateQueries: vi.fn(),
	fetchQuery: vi.fn(),
	cache: new Map<string, unknown>(),
	handlers: new Map<string, () => void>(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
}))

vi.mock("@tanstack/react-query", () => ({
	useQueryClient: () => ({
		invalidateQueries: mocks.invalidateQueries,
		fetchQuery: mocks.fetchQuery,
		getQueryData: (key: unknown[]) => mocks.cache.get(JSON.stringify(key)),
	}),
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		authProfile: {
			me: { queryOptions: () => ({ queryKey: ME_KEY, queryFn: vi.fn() }) },
			bootstrap: { queryOptions: () => ({ queryKey: BOOTSTRAP_KEY, queryFn: vi.fn() }) },
		},
	},
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn((event: string, handler: () => void) => {
		mocks.handlers.set(event, handler)
		return () => mocks.handlers.delete(event)
	}),
}))

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

function cacheProfile(profile: Record<string, unknown>) {
	mocks.cache.set(JSON.stringify(ME_KEY), profile)
}

describe("IdentityRealtimeSync", () => {
	afterEach(() => {
		mocks.handlers.clear()
		mocks.cache.clear()
		vi.clearAllMocks()
	})

	it("refreshes the profile and session, and announces an approval", async () => {
		cacheProfile({ identityStatus: "pending" })
		mocks.fetchQuery.mockResolvedValue({ identityStatus: "verified", identityReviewReason: null })
		render(<IdentityRealtimeSync />)

		mocks.handlers.get("identity:updated")?.()

		expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: BOOTSTRAP_KEY })
		expect(mocks.fetchQuery).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ME_KEY }))
		await waitFor(() => {
			expect(mocks.toastSuccess).toHaveBeenCalledWith("Identity verified", expect.anything())
		})
	})

	it("announces a declined duplicate with the blocked copy", async () => {
		cacheProfile({ identityStatus: "pending" })
		mocks.fetchQuery.mockResolvedValue({
			identityStatus: "rejected",
			identityReviewReason: "dedupe_match",
		})
		render(<IdentityRealtimeSync />)

		mocks.handlers.get("identity:updated")?.()

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith(
				"Identity already registered",
				expect.anything()
			)
		})
	})

	it("stays quiet while the verification is still pending", async () => {
		cacheProfile({ identityStatus: "pending" })
		mocks.fetchQuery.mockResolvedValue({ identityStatus: "pending" })
		render(<IdentityRealtimeSync />)

		mocks.handlers.get("identity:updated")?.()

		await waitFor(() => expect(mocks.fetchQuery).toHaveBeenCalled())
		expect(mocks.toastSuccess).not.toHaveBeenCalled()
		expect(mocks.toastError).not.toHaveBeenCalled()
	})
})
