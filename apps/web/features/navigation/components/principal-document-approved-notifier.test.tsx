import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PrincipalDocumentApprovedNotifier } from "./principal-document-approved-notifier"

const mocks = vi.hoisted(() => ({
	invalidateQueries: vi.fn(),
	push: vi.fn(),
	notifyPrincipalReviewAttention: vi.fn(() => true),
	handlers: new Map<string, (payload?: { reviewRequestId?: string; status?: string; enpApprovalFinal?: boolean }) => void>(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: mocks.push }),
}))

vi.mock("@tanstack/react-query", () => ({
	useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}))

vi.mock("sonner", () => ({
	toast: { message: vi.fn() },
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		documentReviewRequest: {
			key: () => ["orpc", "documentReviewRequest"],
			list: { key: () => ["orpc", "documentReviewRequest", "list"] },
			get: { key: (input?: { input?: { id?: string } }) => ["orpc", "documentReviewRequest", "get", input] },
		},
	},
	orpcClient: { documentReviewRequest: { get: vi.fn() } },
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn(
		(
			event: string,
			handler: (payload?: {
				reviewRequestId?: string
				status?: string
				enpApprovalFinal?: boolean
			}) => void
		) => {
			mocks.handlers.set(event, handler)
			return () => mocks.handlers.delete(event)
		}
	),
}))

vi.mock("@/features/settings/lib/desktop-notifications", () => ({
	ensureNotificationServiceWorker: vi.fn(),
}))

vi.mock("@/features/document-review/lib/notify-principal-review-attention", () => ({
	notifyPrincipalReviewAttention: mocks.notifyPrincipalReviewAttention,
	principalReviewAttentionCopy: () => ({ title: "Quote ready", description: "Review it." }),
}))

describe("PrincipalDocumentApprovedNotifier", () => {
	beforeEach(() => {
		mocks.handlers.clear()
		mocks.invalidateQueries.mockReset()
		mocks.push.mockReset()
		mocks.notifyPrincipalReviewAttention.mockReset()
		mocks.notifyPrincipalReviewAttention.mockReturnValue(true)
	})

	afterEach(() => {
		mocks.handlers.clear()
	})

	it("invalidates every document review query, including get, when a quote is sent", () => {
		render(<PrincipalDocumentApprovedNotifier />)

		mocks.handlers.get("document-review:updated")?.({
			reviewRequestId: "rev_wait_1",
			status: "quote_sent",
		})

		expect(mocks.invalidateQueries).toHaveBeenCalledWith({
			queryKey: ["orpc", "documentReviewRequest"],
		})
		expect(mocks.invalidateQueries).not.toHaveBeenCalledWith({
			queryKey: ["orpc", "documentReviewRequest", "list"],
		})
		const key = mocks.invalidateQueries.mock.calls[0]?.[0]?.queryKey as unknown[]
		expect(key).toEqual(["orpc", "documentReviewRequest"])
		// get queries are prefixed by this key, so they are included in the invalidation.
		expect(["orpc", "documentReviewRequest", "get", { input: { id: "rev_wait_1" } }].slice(0, key.length)).toEqual(
			key
		)
	})
})
