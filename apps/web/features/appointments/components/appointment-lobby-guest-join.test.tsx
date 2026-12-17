import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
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
vi.mock("@/features/dashboard/lib/enp-commission-gate", async importOriginal => {
	const actual =
		await importOriginal<typeof import("@/features/dashboard/lib/enp-commission-gate")>()
	return {
		...actual,
		isEnpCommissionBlocked: () => false,
		isEnpAccreditationBlock: () => false,
	}
})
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

vi.mock("@/features/sessions/components/lobby-media-check", () => ({
	LobbyMediaCheck: ({ onReadyChange }: { onReadyChange?: (ready: boolean) => void }) => {
		React.useEffect(() => {
			onReadyChange?.(true)
		}, [onReadyChange])
		return <div>Camera and microphone</div>
	},
}))
vi.mock("@/features/sessions/components/lobby-location-blocker", () => ({
	LobbyLocationBlocker: ({
		onVerifiedChange,
	}: {
		onVerifiedChange: (verified: boolean) => void
	}) => {
		React.useEffect(() => {
			onVerifiedChange(true)
		}, [onVerifiedChange])
		return <div>Location Verified</div>
	},
}))
vi.mock("./ren-session-attestation-panel", async importOriginal => {
	const actual = await importOriginal<typeof import("./ren-session-attestation-panel")>()
	return {
		...actual,
		RenSessionAttestationPanel: ({
			acknowledged,
			onAcknowledgedChange,
		}: {
			acknowledged: boolean
			onAcknowledgedChange: (acknowledged: boolean) => void
		}) => (
			<label>
				<input
					type="checkbox"
					checked={acknowledged}
					onChange={e => onAcknowledgedChange(e.target.checked)}
				/>
				I have read and acknowledge the foregoing statement.
			</label>
		),
	}
})

function renderLobby() {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return render(
		<QueryClientProvider client={client}>
			<AppointmentLobbyContent appointmentId="apt-1" guestInviteToken="invite-token" />
		</QueryClientProvider>
	)
}

async function completeChecksAndFindEnter() {
	const ack = await screen.findByRole("checkbox", {
		name: "I have read and acknowledge the foregoing statement.",
	})
	if (!(ack as HTMLInputElement).checked) fireEvent.click(ack)
	const buttons = await screen.findAllByRole("button", { name: /Enter REN|Start REN|Join REN/i })
	return buttons[0]!
}

describe("AppointmentLobbyContent invited-signer Session lobby", () => {
	beforeEach(() => {
		h.prejoinReady = false
		sessionStorage.clear()
		h.routerPush.mockReset()
		h.issueGuestJoin.mutateAsync = vi.fn(() =>
			Promise.resolve({ token: "t", livekitUrl: "wss://lk.test" })
		)
		h.issueGuestJoin.isPending = false
	})

	it("shows the Session lobby with the Enter button and does not join automatically", async () => {
		renderLobby()

		expect(await screen.findByRole("heading", { name: "Session lobby" })).toBeVisible()
		expect(screen.queryByRole("heading", { name: "Join live session" })).toBeNull()
		const enter = await completeChecksAndFindEnter()
		expect(enter).toBeVisible()

		// Checks passed, but guests now enter with the button like the booking client.
		await new Promise(resolve => setTimeout(resolve, 50))
		expect(h.issueGuestJoin.mutateAsync).not.toHaveBeenCalled()
		expect(h.routerPush).not.toHaveBeenCalled()

		fireEvent.click(enter)
		await waitFor(() => {
			expect(h.issueGuestJoin.mutateAsync).toHaveBeenCalledWith({
				appointmentId: "apt-1",
				guestInviteToken: "invite-token",
			})
		})
		await waitFor(() => {
			expect(h.routerPush).toHaveBeenCalledWith("/appointments/apt-1/meeting")
		})
	})

	it("maps a Sentry-enhanced fetch failure to a clear Retry message and stays in the Session lobby", async () => {
		h.issueGuestJoin.mutateAsync = vi
			.fn()
			.mockRejectedValue(new TypeError("Failed to fetch (stg-notario-qsign.quanbyit.com)"))

		renderLobby()

		const enter = await completeChecksAndFindEnter()
		fireEvent.click(enter)

		await waitFor(() => {
			expect(h.issueGuestJoin.mutateAsync).toHaveBeenCalled()
		})
		await waitFor(() => {
			expect(
				screen.getByText("Could not open the meeting — check your connection and tap Retry.")
			).toBeVisible()
		})
		expect(screen.getByRole("heading", { name: "Session lobby" })).toBeVisible()
		expect(h.routerPush).not.toHaveBeenCalled()
	})
})
