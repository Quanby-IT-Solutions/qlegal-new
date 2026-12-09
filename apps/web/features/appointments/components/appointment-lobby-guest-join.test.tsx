import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppointmentLobbyContent } from "./appointment-lobby-content"

const h = vi.hoisted(() => {
	const mutation = (overrides: Record<string, unknown> = {}) => ({
		mutate: () => undefined,
		mutateAsync: vi.fn(() => Promise.resolve({ token: "t", livekitUrl: "wss://lk.test" })),
		isPending: false,
		isError: false,
		error: null,
		reset: () => undefined,
		...overrides,
	})
	const query = (data?: unknown) => ({
		data,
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
				return /Mutation$/.test(key) ? () => mutation() : () => query()
			},
			has: () => true,
		})

	return {
		stubModule,
		mutation,
		query,
		routerPush: vi.fn(),
		issueGuestJoin: mutation(),
		apt: {
			id: "apt-1",
			status: "in_session",
			canRejoin: true,
			sessionMode: "remote",
			appointmentPurpose: "notarization",
			kind: "standard",
			viewerIsGuestInvitee: true,
			enpId: "enp-1",
			clientId: "client-1",
			title: "Test session",
			enpName: "Notary",
			notarizationType: "jurat",
			signerAdmissionMode: "open",
		},
		prejoinReady: false as boolean,
	}
})

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: vi.fn(), push: h.routerPush }),
}))
vi.mock("next/link", () => ({
	default: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "guest-1" } }, isPending: false }),
	},
}))
vi.mock("@/services/orpc/client", () => ({
	orpc: {
		appointment: { get: { key: () => ["appointment"] } },
	},
	orpcClient: {
		session: {
			lobbyCheck: () => Promise.resolve({ kind: "ok", appointmentTitle: "Test session" }),
		},
	},
}))
vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: () => () => undefined,
}))

vi.mock("@/features/appointments/api/appointments.hooks", () =>
	h.stubModule({
		useAppointmentQuery: () => h.query(h.apt),
		useAppointmentStatusMutation: () => h.mutation(),
		useIssueJoinTokenMutation: () => h.mutation(),
	})
)
vi.mock("@/features/appointments/api/session-guest.hooks", () =>
	h.stubModule({
		useIssueGuestJoinTokenMutation: () => h.issueGuestJoin,
		useHybridSignerSetupQuery: () => h.query({ slots: [] }),
	})
)
vi.mock("@/features/appointments/api/meeting.hooks", () => h.stubModule())
vi.mock("@/features/appointments/api/ien-attestation.hooks", () => h.stubModule())
vi.mock("@/features/document-review/api/document-review.hooks", () =>
	h.stubModule({
		useDocumentReviewRequestsQuery: () => h.query([]),
	})
)
vi.mock("@/features/sessions/api/session-signer-queue.hooks", () => h.stubModule())
vi.mock("@/features/dashboard/api/dashboard.hooks", () =>
	h.stubModule({
		useAuthProfileMeQuery: () =>
			h.query({ identityStatus: "verified", role: "client", dailyLivenessRequired: false }),
	})
)
vi.mock("@/features/edst/api/edst.hooks", () => ({
	useSessionStartBlockedByEdst: () => false,
}))
vi.mock("@/features/kyc/lib/profile-kyc-gate", () => ({
	isProfileKycVerified: () => true,
}))
vi.mock("@/features/dashboard/lib/enp-commission-gate", () => ({
	isEnpCommissionBlocked: () => false,
}))
vi.mock("../lib/livekit-join-storage", () => ({
	storeJoinPayload: vi.fn(),
}))

vi.mock("./guest-meeting-prejoin-checks", () => ({
	GuestMeetingPrejoinChecks: ({
		joining,
		errorMessage,
		onRetryJoin,
		onAllStepsReady,
	}: {
		joining?: boolean
		errorMessage?: string | null
		onRetryJoin?: () => void
		onAllStepsReady: (ready: boolean) => void
	}) => {
		React.useEffect(() => {
			if (errorMessage) {
				onAllStepsReady(false)
				return
			}
			if (!h.prejoinReady) {
				h.prejoinReady = true
				onAllStepsReady(true)
			}
		}, [errorMessage, onAllStepsReady])
		return (
			<div>
				<h1>Join live session</h1>
				{joining ? <p>Joining meeting…</p> : <p>Complete checks</p>}
				{errorMessage ? <p>{errorMessage}</p> : null}
				{errorMessage && onRetryJoin ? (
					<button type="button" onClick={onRetryJoin}>
						Retry
					</button>
				) : null}
			</div>
		)
	},
}))

function renderLobby() {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return render(
		<QueryClientProvider client={client}>
			<AppointmentLobbyContent appointmentId="apt-1" guestInviteToken="invite-token" />
		</QueryClientProvider>
	)
}

describe("AppointmentLobbyContent invited-signer join transition", () => {
	beforeEach(() => {
		h.prejoinReady = false
		h.routerPush.mockReset()
		h.issueGuestJoin.mutateAsync = vi.fn(() =>
			Promise.resolve({ token: "t", livekitUrl: "wss://lk.test" })
		)
		h.issueGuestJoin.isPending = false
	})

	it("keeps the prejoin shell instead of flashing Session lobby when join becomes ready", async () => {
		renderLobby()

		await waitFor(() => {
			expect(screen.getByText("Joining meeting…")).toBeVisible()
		})
		expect(screen.getByRole("heading", { name: "Join live session" })).toBeVisible()
		expect(screen.queryByRole("heading", { name: "Session lobby" })).toBeNull()
		expect(screen.queryByRole("button", { name: /Enter REN|Start REN|Join REN/i })).toBeNull()

		await waitFor(() => {
			expect(h.routerPush).toHaveBeenCalledWith("/appointments/apt-1/meeting")
		})
	})

	it("maps a Sentry-enhanced fetch failure to a clear Retry message without leaving prejoin", async () => {
		h.issueGuestJoin.mutateAsync = vi
			.fn()
			.mockRejectedValue(new TypeError("Failed to fetch (stg-notario-qsign.quanbyit.com)"))

		renderLobby()

		await waitFor(() => {
			expect(h.issueGuestJoin.mutateAsync).toHaveBeenCalled()
		})
		await waitFor(() => {
			expect(
				screen.getByText(
					"Could not open the meeting — check your connection and tap Retry."
				)
			).toBeVisible()
		})
		expect(screen.getByRole("button", { name: "Retry" })).toBeVisible()
		expect(screen.getByRole("heading", { name: "Join live session" })).toBeVisible()
		expect(h.routerPush).not.toHaveBeenCalled()
	})
})
