import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AppointmentMeetingContent } from "./appointment-meeting-content"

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
		apt: {
			id: "apt-1",
			status: "in_session",
			canRejoin: true,
			sessionMode: "remote",
			appointmentPurpose: "notarization",
			kind: "standard",
			viewerIsGuestInvitee: true,
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			signerAdmissionMode: "open",
			clientId: "client-1",
			enpId: "enp-1",
			title: "Guest session",
		},
	}
})

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock("next/link", () => ({
	default: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock("next/dynamic", () => ({
	default: () =>
		function DynamicStub({ children }: { children?: React.ReactNode }) {
			return <div data-testid="livekit-room">{children}</div>
		},
}))
vi.mock("sonner", () => ({
	toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), message: vi.fn() },
}))
vi.mock("@/core/hooks/use-can-share-screen", () => ({ useCanShareScreen: () => true }))
vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: { useSession: () => ({ data: { user: { id: "guest-1" } }, isPending: false }) },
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
		token: "guest-join-token",
		sessionRoomId: "room-1",
		participantRole: "guest_signer",
	}),
	storeJoinPayload: () => undefined,
	clearJoinPayload: () => undefined,
}))
vi.mock("../lib/livekit-token-expiry", () => ({ liveKitTokenRefreshDelayMs: () => null }))
vi.mock("./cancel-appointment-dialog", () => h.stubModule())
vi.mock("./guest-meeting-prejoin-checks", () => ({
	GuestMeetingPrejoinChecks: () => <h1>Join live session</h1>,
}))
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

describe("AppointmentMeetingContent invited-signer cached join", () => {
	it("skips GuestMeetingPrejoinChecks when a join token is already cached", () => {
		const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
		render(
			<QueryClientProvider client={client}>
				<AppointmentMeetingContent appointmentId="apt-1" guestInviteToken="invite-token" />
			</QueryClientProvider>
		)

		expect(screen.queryByRole("heading", { name: "Join live session" })).toBeNull()
		expect(screen.getByTestId("livekit-room")).toBeVisible()
	})
})
