import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SecretaryRealtimeNotifier } from "./secretary-realtime-notifier"

const mocks = vi.hoisted(() => ({
	invalidateQueries: vi.fn(),
	push: vi.fn(),
	toastMessage: vi.fn(),
	handlers: new Map<string, (payload?: { reviewRequestId?: string; appointmentId?: string }) => void>(),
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

vi.mock("@/services/orpc/client", () => ({
	orpc: { secretary: { key: () => ["orpc", "secretary"] } },
	orpcClient: { documentReviewRequest: { get: vi.fn() } },
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn(
		(event: string, handler: (payload?: { reviewRequestId?: string; appointmentId?: string }) => void) => {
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

describe("SecretaryRealtimeNotifier", () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})

	afterEach(() => {
		vi.useRealTimers()
		mocks.handlers.clear()
		mocks.invalidateQueries.mockReset()
		mocks.push.mockReset()
		mocks.toastMessage.mockReset()
	})

	it("debounces secretary queue refreshes when a new appointment arrives", () => {
		render(<SecretaryRealtimeNotifier />)

		mocks.handlers.get("appointments:pending")?.({ appointmentId: "apt-1" })
		mocks.handlers.get("appointments:pending")?.({ appointmentId: "apt-1" })

		expect(mocks.invalidateQueries).not.toHaveBeenCalled()

		vi.advanceTimersByTime(400)

		expect(mocks.invalidateQueries).toHaveBeenCalledTimes(1)
		expect(mocks.invalidateQueries).toHaveBeenCalledWith({
			queryKey: ["orpc", "secretary"],
		})
	})

	it("shows a toast when a client uploads a document for the ENP", () => {
		render(<SecretaryRealtimeNotifier />)

		mocks.handlers.get("document-review:pending")?.({ reviewRequestId: "rev-1" })

		expect(mocks.toastMessage).toHaveBeenCalledWith(
			"New client document upload",
			expect.objectContaining({
				id: "secretary-document-upload-rev-1",
				description: "A client uploaded documents for your ENP's review.",
			})
		)
	})

	it("shows a toast when a new appointment request arrives", () => {
		render(<SecretaryRealtimeNotifier />)

		mocks.handlers.get("appointments:pending")?.({ appointmentId: "apt-2" })

		expect(mocks.toastMessage).toHaveBeenCalledWith(
			"New appointment request",
			expect.objectContaining({
				id: "secretary-appointment-pending-apt-2",
				description: "A client requested an appointment with your ENP.",
			})
		)
	})
})
