import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { PresenceStatusResult } from "@repo/contracts"

import { IenPresenceGate } from "./ien-presence-gate"

const mocks = vi.hoisted(() => ({
	presenceStatus: undefined as PresenceStatusResult | undefined,
	dailyLivenessVerified: false,
	refetchPresenceStatus: vi.fn(),
	capturePresence: vi.fn(),
}))

vi.mock("@/features/appointments/api/daily-liveness.hooks", () => ({
	useDailyLivenessStatusQuery: () => ({
		data: { isVerified: mocks.dailyLivenessVerified },
		isLoading: false,
		isFetching: false,
		refetch: vi.fn(),
	}),
	useStartDailyLivenessMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: {
			id: "u1",
			role: "client",
			dailyLivenessRequired: true,
			dailyLivenessComplete: mocks.dailyLivenessVerified,
		},
		isLoading: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/appointments/api/session-presence.hooks", () => ({
	useCapturePresenceMutation: () => ({
		mutateAsync: mocks.capturePresence,
	}),
	usePresenceStatusQuery: () => ({
		data: mocks.presenceStatus,
		refetch: mocks.refetchPresenceStatus,
	}),
}))

vi.mock("@/features/sessions/components/background-location-capture", () => ({
	BackgroundLocationCapture: ({
		enabled,
		timeoutMs,
		onLocation,
	}: {
		enabled: boolean
		timeoutMs?: number
		onLocation?: (location: {
			latitude: number
			longitude: number
			accuracyMeters?: number
			verified: boolean
		}) => void
	}) => (
		<button
			type="button"
			data-testid="background-location"
			data-enabled={String(enabled)}
			data-timeout-ms={timeoutMs ?? ""}
			onClick={() =>
				onLocation?.({ latitude: 14.5, longitude: 121, accuracyMeters: 25, verified: false })
			}
		>
			background location
		</button>
	),
}))

function presenceStatus(overrides: Partial<PresenceStatusResult> = {}): PresenceStatusResult {
	return {
		gateOpen: false,
		self: {
			captured: false,
			fresh: false,
			locationVerified: false,
			livenessPassed: true,
			capturedAt: null,
		},
		counterpart: {
			present: true,
			fresh: true,
			capturedAt: "2026-08-31T02:15:00.000Z",
		},
		counterpartRequired: false,
		withinRadius: null,
		distanceMeters: null,
		radiusMeters: 50,
		freshnessTtlMinutes: 15,
		blockedReason: "self_not_captured",
		...overrides,
	}
}

function renderGate(onGateOpen = vi.fn()) {
	render(
		<IenPresenceGate
			appointmentId="apt-1"
			role="principal"
			returnPath="/sign"
			onGateOpen={onGateOpen}
		/>
	)
	return onGateOpen
}

describe("IenPresenceGate", () => {
	beforeEach(() => {
		mocks.presenceStatus = undefined
		mocks.dailyLivenessVerified = false
		mocks.refetchPresenceStatus.mockResolvedValue(undefined)
		mocks.capturePresence.mockReset()
	})

	it("starts the background location only after today's liveness is complete", () => {
		renderGate()
		expect(screen.getByText("Today's liveness")).toBeTruthy()
		expect(screen.getByRole("button", { name: "Start liveness" })).toBeTruthy()
		expect(screen.getByTestId("background-location")).toHaveAttribute("data-enabled", "false")
	})

	it("enables the background location when daily liveness is already complete", () => {
		mocks.dailyLivenessVerified = true
		renderGate()
		expect(screen.queryByRole("button", { name: "Start liveness" })).toBeNull()
		expect(screen.getByTestId("background-location")).toHaveAttribute("data-enabled", "true")
		expect(screen.getByTestId("background-location")).toHaveAttribute("data-timeout-ms", "60000")
	})

	it("opens the gate on liveness alone, with no location captured and no location UI", () => {
		mocks.dailyLivenessVerified = true
		mocks.presenceStatus = presenceStatus({ gateOpen: true, blockedReason: null })
		const onGateOpen = renderGate()

		expect(onGateOpen).toHaveBeenCalledTimes(1)
		expect(mocks.capturePresence).not.toHaveBeenCalled()
		expect(screen.queryByRole("alert")).toBeNull()
		expect(screen.queryByText(/retry/i)).toBeNull()
		expect(screen.queryByText(/location check|your location|verify.*location/i)).toBeNull()
	})

	it("saves the background location as the presence capture", async () => {
		mocks.dailyLivenessVerified = true
		mocks.capturePresence.mockResolvedValue({})
		renderGate()

		screen.getByTestId("background-location").click()

		await vi.waitFor(() =>
			expect(mocks.capturePresence).toHaveBeenCalledWith({
				appointmentId: "apt-1",
				latitude: 14.5,
				longitude: 121,
				accuracyMeters: 25,
			})
		)
	})

	it("shows nothing and does not block when saving the presence capture fails", async () => {
		mocks.dailyLivenessVerified = true
		mocks.presenceStatus = presenceStatus({ gateOpen: true, blockedReason: null })
		mocks.capturePresence.mockRejectedValue(new Error("Verify your location before capturing"))
		const onGateOpen = renderGate()

		screen.getByTestId("background-location").click()
		await vi.waitFor(() => expect(mocks.capturePresence).toHaveBeenCalled())

		expect(screen.queryByRole("alert")).toBeNull()
		expect(screen.queryByText(/retry presence capture/i)).toBeNull()
		expect(onGateOpen).toHaveBeenCalled()
	})

	it("does not open for a missing liveness pass, and says nothing about location", () => {
		mocks.dailyLivenessVerified = false
		mocks.presenceStatus = presenceStatus({ gateOpen: false, blockedReason: "liveness_missing" })
		const onGateOpen = renderGate()

		expect(onGateOpen).not.toHaveBeenCalled()
		expect(screen.queryByText(/too far|within \d+m|ENP signing location/i)).toBeNull()
	})
})
