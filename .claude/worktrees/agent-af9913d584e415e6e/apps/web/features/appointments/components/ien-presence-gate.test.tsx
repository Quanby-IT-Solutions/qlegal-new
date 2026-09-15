import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { PresenceStatusResult } from "@repo/contracts"

import { IenPresenceGate } from "./ien-presence-gate"

const mocks = vi.hoisted(() => ({
	presenceStatus: undefined as PresenceStatusResult | undefined,
	sessionLivenessVerified: false,
	refetchPresenceStatus: vi.fn(),
	capturePresence: vi.fn(),
}))

vi.mock("@/features/appointments/api/session-liveness.hooks", () => ({
	useSessionLivenessStatusQuery: () => ({
		data: { isVerified: mocks.sessionLivenessVerified },
		isLoading: false,
		isFetching: false,
		refetch: vi.fn(),
	}),
	useStartHostedLivenessMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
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

vi.mock("@/features/appointments/components/lobby-hyperverge-liveness-check", () => ({
	LobbyHypervergeLivenessCheck: () => <div data-testid="liveness-gate">Liveness gate</div>,
}))

vi.mock("@/features/sessions/components/lobby-location-blocker", () => ({
	LobbyLocationBlocker: ({ livenessVerified }: { livenessVerified: boolean }) => (
		<div data-testid="location-gate">
			{livenessVerified ? "Location unlocked" : "Location locked"}
		</div>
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

describe("IenPresenceGate", () => {
	beforeEach(() => {
		mocks.presenceStatus = undefined
		mocks.sessionLivenessVerified = false
		mocks.refetchPresenceStatus.mockResolvedValue(undefined)
		mocks.capturePresence.mockReset()
	})

	it("unlocks location capture when session liveness was already completed", () => {
		mocks.presenceStatus = presenceStatus()
		mocks.sessionLivenessVerified = true

		render(
			<IenPresenceGate
				appointmentId="8fa22f60-d557-4e41-a923-d14904ea4ad8"
				role="principal"
				returnPath="/appointments/8fa22f60-d557-4e41-a923-d14904ea4ad8/ien-sign"
				onGateOpen={() => undefined}
			/>
		)

		expect(screen.getByTestId("location-gate")).toHaveTextContent("Location unlocked")
	})
})
