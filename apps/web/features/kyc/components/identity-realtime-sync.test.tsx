import { render, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { dismissMobileBanner, getMobileBanners } from "@/core/lib/mobile-banner"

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
		window.innerWidth = 1024
		dismissMobileBanner("identity-decision")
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

	describe("phone banner", () => {
		async function decide(profile: Record<string, unknown>) {
			cacheProfile({ identityStatus: "pending" })
			mocks.fetchQuery.mockResolvedValue(profile)
			render(<IdentityRealtimeSync />)
			mocks.handlers.get("identity:updated")?.()
			await waitFor(() => expect(mocks.toastError).toHaveBeenCalled())
		}

		it("shows a declined banner on phones", async () => {
			window.innerWidth = 500
			await decide({ identityStatus: "rejected", identityReviewReason: null })

			expect(getMobileBanners()).toEqual([
				{ id: "identity-decision", title: "Identity verification declined" },
			])
		})

		it("shows the duplicate banner on phones", async () => {
			window.innerWidth = 500
			await decide({ identityStatus: "rejected", identityReviewReason: "dedupe_match" })

			expect(getMobileBanners()).toEqual([
				expect.objectContaining({ id: "identity-decision", title: "Identity already registered" }),
			])
		})

		it("shows no banner on desktop, where the toast still appears", async () => {
			await decide({ identityStatus: "rejected", identityReviewReason: null })

			expect(getMobileBanners()).toEqual([])
		})
	})
})
