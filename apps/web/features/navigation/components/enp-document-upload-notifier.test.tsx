import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { dismissMobileBanner, getMobileBanners } from "@/core/lib/mobile-banner"

import { EnpDocumentUploadNotifier } from "./enp-document-upload-notifier"

const mocks = vi.hoisted(() => ({
	invalidateQueries: vi.fn(),
	push: vi.fn(),
	toastMessage: vi.fn(),
	activeContext: "personal" as "personal" | "firm",
	handlers: new Map<string, (payload?: { reviewRequestId?: string }) => void>(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: mocks.push }),
}))

vi.mock("@tanstack/react-query", () => ({
	useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}))

vi.mock("sonner", () => ({
	toast: { message: mocks.toastMessage },
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useSessionBootstrapQuery: () => ({
		data: { activeContext: mocks.activeContext },
	}),
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		documentReviewRequest: {
			key: () => ["orpc", "documentReviewRequest"],
			list: { key: () => ["orpc", "documentReviewRequest", "list"] },
			listFailedUploadAttempts: {
				key: () => ["orpc", "documentReviewRequest", "listFailedUploadAttempts"],
			},
		},
	},
	orpcClient: { documentReviewRequest: { get: vi.fn() } },
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn(
		(event: string, handler: (payload?: { reviewRequestId?: string }) => void) => {
			mocks.handlers.set(event, handler)
			return () => mocks.handlers.delete(event)
		}
	),
}))

vi.mock("@/features/settings/lib/desktop-notifications", () => ({
	ensureNotificationServiceWorker: vi.fn(),
	showDocumentUploadDesktopNotification: vi.fn(),
}))

vi.mock("@/features/settings/lib/notification-preferences", () => ({
	loadNotificationPreferences: () => ({
		appointmentReminders: true,
		documentUpdates: true,
		documentUploadAlert: "off",
		sessionAlerts: true,
		emailDigest: false,
	}),
}))

vi.mock("@/features/settings/lib/play-notification-sound", () => ({
	playDocumentUploadNotificationSound: vi.fn(),
	playDocumentUploadNotificationVoice: vi.fn(),
}))

describe("EnpDocumentUploadNotifier", () => {
	beforeEach(() => {
		mocks.activeContext = "personal"
		mocks.handlers.clear()
		mocks.invalidateQueries.mockReset()
		mocks.push.mockReset()
		mocks.toastMessage.mockReset()
	})

	afterEach(() => {
		mocks.handlers.clear()
		window.innerWidth = 1024
		for (const banner of getMobileBanners()) dismissMobileBanner(banner.id)
	})

	it("toasts shared-pool uploads in personal workspace", () => {
		render(<EnpDocumentUploadNotifier />)

		mocks.handlers.get("document-review:open")?.({ reviewRequestId: "rev-open-1" })

		expect(mocks.toastMessage).toHaveBeenCalledWith(
			"New client document upload",
			expect.objectContaining({
				id: "document-upload-rev-open-1",
				description:
					"A client uploaded documents to the shared pool — approve it from Available Documents.",
			})
		)
	})

	it("does not toast shared-pool uploads while in firm / enterprise workspace", () => {
		mocks.activeContext = "firm"
		render(<EnpDocumentUploadNotifier />)

		mocks.handlers.get("document-review:open")?.({ reviewRequestId: "rev-open-2" })

		expect(mocks.toastMessage).not.toHaveBeenCalled()
	})

	it("still toasts directed uploads in firm workspace", () => {
		mocks.activeContext = "firm"
		render(<EnpDocumentUploadNotifier />)

		mocks.handlers.get("document-review:pending")?.({ reviewRequestId: "rev-pending-1" })

		expect(mocks.toastMessage).toHaveBeenCalledWith(
			"New client document upload",
			expect.objectContaining({
				id: "document-upload-rev-pending-1",
				description: "A client uploaded documents for your review.",
			})
		)
	})

	it("opens the Reviews tab with the uploaded review selected", () => {
		render(<EnpDocumentUploadNotifier />)

		mocks.handlers.get("document-review:pending")?.({ reviewRequestId: "rev-pending-2" })

		const toastArgs = mocks.toastMessage.mock.calls.at(-1)?.[1] as {
			action?: { onClick?: () => void }
		}
		toastArgs.action?.onClick?.()

		expect(mocks.push).toHaveBeenCalledWith(
			"/appointments?tab=reviews&review=rev-pending-2"
		)
	})

	it("opens Available Documents for shared-pool uploads", () => {
		render(<EnpDocumentUploadNotifier />)

		mocks.handlers.get("document-review:open")?.({ reviewRequestId: "rev-open-3" })

		const toastArgs = mocks.toastMessage.mock.calls.at(-1)?.[1] as {
			action?: { onClick?: () => void }
		}
		toastArgs.action?.onClick?.()

		expect(mocks.push).toHaveBeenCalledWith("/available-documents?review=rev-open-3")
		expect(mocks.invalidateQueries).toHaveBeenCalledWith({
			queryKey: ["orpc", "documentReviewRequest"],
		})
	})

	describe("failed client upload", () => {
		const payload = { attemptId: "att-1", clientName: "Ana Cruz", viaQrInvite: false }

		it("shows a banner on phones", () => {
			window.innerWidth = 500
			render(<EnpDocumentUploadNotifier />)

			mocks.handlers.get("document-review:failed-upload-attempt")?.(payload as never)

			expect(getMobileBanners()).toEqual([
				{
					id: "failed-upload-att-1",
					title: "Client upload did not go through",
					description: "Ana Cruz tried to upload to you, but it did not go through.",
				},
			])
		})

		it("shows no banner on desktop, where the toast still appears", () => {
			render(<EnpDocumentUploadNotifier />)

			mocks.handlers.get("document-review:failed-upload-attempt")?.({
				...payload,
				attemptId: "att-2",
			} as never)

			expect(mocks.toastMessage).toHaveBeenCalledWith(
				"Client upload did not go through",
				expect.anything()
			)
			expect(getMobileBanners()).toEqual([])
		})
	})
})
