import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppointmentMeetingContent } from "./appointment-meeting-content"

/**
 * Wiring test for the real AppointmentMeetingContent: after a start-recording attempt that ends
 * without an active recording (a plain failure, or "finalizing" retries running out), a later
 * onConnected (the reconnect) must start recording again. Everything the meeting page pulls in
 * (hooks, LiveKit, panels) is stubbed; only the start-recording wiring is real.
 */

const h = vi.hoisted(() => {
	const mutation = () => ({
		mutate: () => undefined,
		mutateAsync: () => Promise.resolve(undefined),
		isPending: false,
		isError: false,
		error: null,
		reset: () => undefined,
	})
	const query = () => ({
		data: undefined,
		isPending: false,
		isLoading: false,
		isError: false,
		isFetching: false,
		error: null,
		refetch: () => Promise.resolve(undefined),
	})
	/** Any export is a hook-shaped stub; components (capitalised) render nothing. */
	const stubModule = (overrides: Record<string, unknown> = {}) =>
		new Proxy(overrides, {
			get(target, key) {
				if (key === "then") return undefined
				if (typeof key !== "string") return undefined
				if (key in target) return target[key]
				if (/^[A-Z]/.test(key)) return () => null
				return /Mutation$/.test(key) ? mutation : query
			},
			has: () => true,
		})
	return {
		stubModule,
		startRecording: vi.fn(),
		toastError: vi.fn(),
		apt: {
			id: "apt-1",
			status: "in_session",
			canRejoin: true,
			sessionMode: "remote",
			appointmentPurpose: "notarization",
			kind: "standard",
			clientRecordingRequested: true,
			enpRecordingRequested: false,
			signerAdmissionMode: "open",
			clientId: "client-1",
			enpId: "enp-1",
		},
	}
})

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock("next/link", () => ({
	default: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
// next/dynamic: the LiveKit room boundary becomes a button that fires its onConnected.
vi.mock("next/dynamic", () => ({
	default: () =>
		function DynamicStub(props: { onConnected?: () => void; children?: React.ReactNode }) {
			return (
				<div>
					<button type="button" onClick={() => props.onConnected?.()}>
						simulate-connected
					</button>
					{props.children}
				</div>
			)
		},
}))
vi.mock("sonner", () => ({ toast: { error: h.toastError, success: vi.fn(), info: vi.fn() } }))
vi.mock("@/core/hooks/use-can-share-screen", () => ({ useCanShareScreen: () => true }))
vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: { useSession: () => ({ data: { user: { id: "client-1" } }, isPending: false }) },
}))
vi.mock("@/services/orpc/client", () => ({ orpc: {} }))
vi.mock("@/services/ws/ws-client", () => ({
	joinSessionRoom: () => Promise.resolve(),
	leaveSessionRoom: () => Promise.resolve(),
	subscribeQlegalEvent: () => () => undefined,
}))
vi.mock("@/env", () => ({ env: {} }))

vi.mock("@/features/appointments/api/appointments.hooks", () =>
	h.stubModule({ useAppointmentQuery: () => ({ data: h.apt, isPending: false, error: null }) })
)
vi.mock("@/features/appointments/api/meeting.hooks", () =>
	h.stubModule({
		useStartSessionRecordingMutation: () => ({
			mutateAsync: h.startRecording,
			mutate: () => undefined,
			isPending: false,
		}),
		// The catch-all stub renders components as null, which would drop the room.
		SessionNotaryPresenceProvider: ({ children }: { children?: React.ReactNode }) => children,
	})
)
vi.mock("@/features/appointments/api/ien-attestation.hooks", () => h.stubModule())
vi.mock("@/features/appointments/api/session-guest.hooks", () => h.stubModule())
vi.mock("@/features/appointments/api/use-document-signing", () => h.stubModule())
vi.mock("@/features/appointments/api/use-meeting-plotting", () => h.stubModule())
vi.mock("@/features/sessions/api/session-signer-queue.hooks", () => h.stubModule())
vi.mock("@/features/appointments/lib/use-meeting-notarized-pdf-end-session-gate", () =>
	h.stubModule()
)
vi.mock("@/features/appointments/lib/ren-meeting-tab-coordinator", () =>
	h.stubModule({
		useRenMeetingTabCoordinator: () => ({
			status: "active",
			claim: () => true,
			release: () => undefined,
			takeOver: () => undefined,
		}),
	})
)
vi.mock("../lib/livekit-join-storage", () => ({
	readJoinPayload: () => ({
		livekitUrl: "wss://livekit.test",
		token: "t",
		sessionRoomId: "room-1",
		participantRole: "client",
	}),
	storeJoinPayload: () => undefined,
	clearJoinPayload: () => undefined,
}))
vi.mock("../lib/livekit-token-expiry", () => ({ liveKitTokenRefreshDelayMs: () => null }))
vi.mock("./cancel-appointment-dialog", () => h.stubModule())
vi.mock("./guest-meeting-prejoin-checks", () => h.stubModule())
vi.mock("./meeting/client-join-presence-watcher", () => h.stubModule())
vi.mock("./meeting/dialogs/leave-pending-enb-dialog", () => h.stubModule())
vi.mock("./meeting/enb-principal-handoff-panel", () => h.stubModule())
vi.mock("./meeting/enp-join-presence-watcher", () => h.stubModule())
vi.mock("./meeting/meeting-dynamic-panels", () => h.stubModule())
vi.mock("./meeting/meeting-payment-status-strip", () => h.stubModule())
vi.mock("./meeting/meeting-payment-tab", () => h.stubModule())
vi.mock("./meeting/meeting-recording-status-banner", () => h.stubModule())
vi.mock("./meeting/meeting-video-stage", () => h.stubModule())
vi.mock("./meeting/session-chat-panel", () => h.stubModule())
vi.mock("./meeting/session-participants-panel", () => h.stubModule())
vi.mock("./meeting/signing-screen-share-gate", () => h.stubModule())
vi.mock("./ren-reschedule-dialog", () => h.stubModule())

function renderMeeting() {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return render(
		<QueryClientProvider client={client}>
			<AppointmentMeetingContent appointmentId="apt-1" />
		</QueryClientProvider>
	)
}

const connect = () => fireEvent.click(screen.getByText("simulate-connected"))

describe("AppointmentMeetingContent start-recording wiring", () => {
	beforeEach(() => {
		h.startRecording.mockReset()
		h.toastError.mockReset()
	})

	it("starts recording once on connect, then lets a reconnect start it again after a failure", async () => {
		h.startRecording
			.mockResolvedValueOnce({ recordingActive: false, reason: "failed", message: "boom" })
			.mockResolvedValueOnce({ recordingActive: true, reason: "started" })
		renderMeeting()

		await waitFor(() => expect(h.startRecording).toHaveBeenCalledTimes(1))
		expect(h.startRecording).toHaveBeenCalledWith("room-1")
		await waitFor(() =>
			expect(h.toastError).toHaveBeenCalledWith(expect.stringContaining("did not start"))
		)

		await act(async () => {
			connect()
		})
		await waitFor(() => expect(h.startRecording).toHaveBeenCalledTimes(2))

		// Now recording: further connects must not start a second recording.
		await act(async () => {
			connect()
		})
		expect(h.startRecording).toHaveBeenCalledTimes(2)
	})

	it("retries on finalizing without a failure toast, and a reconnect can restart once retries run out", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true })
		try {
			h.startRecording.mockResolvedValue({ recordingActive: false, reason: "finalizing" })
			renderMeeting()

			await vi.advanceTimersByTimeAsync(0)
			expect(h.startRecording).toHaveBeenCalledTimes(1)
			expect(h.toastError).not.toHaveBeenCalled()

			await vi.advanceTimersByTimeAsync(3000 * 4 + 100)
			expect(h.startRecording).toHaveBeenCalledTimes(5)
			// Retries are over: now it fails normally.
			expect(h.toastError).toHaveBeenCalledTimes(1)

			h.startRecording.mockResolvedValue({ recordingActive: true, reason: "started" })
			await act(async () => {
				connect()
			})
			await vi.advanceTimersByTimeAsync(0)
			expect(h.startRecording).toHaveBeenCalledTimes(6)
		} finally {
			vi.useRealTimers()
		}
	})
})
