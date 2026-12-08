import { render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { PresenceStatusResult } from "@repo/contracts"

import { IenPresenceGate } from "./ien-presence-gate"

const mocks = vi.hoisted(() => ({
	presenceStatus: undefined as PresenceStatusResult | undefined,
	dailyLivenessRequired: true,
	dailyLivenessVerified: false,
	refetchPresenceStatus: vi.fn(),
	capturePresence: vi.fn(),
	mobile: false,
}))

vi.mock("@/core/hooks/use-mobile", () => ({ useIsMobile: () => mocks.mobile }))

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
			dailyLivenessRequired: mocks.dailyLivenessRequired,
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

vi.mock("@/features/sessions/components/lobby-location-blocker", () => ({
	LobbyLocationBlocker: ({
		livenessVerified,
		pipelineEnabled,
		geolocationTimeoutMs,
		variant,
	}: {
		livenessVerified: boolean
		pipelineEnabled?: boolean
		geolocationTimeoutMs?: number
		variant?: string
	}) => (
		<div
			data-testid="location-gate"
			data-variant={variant ?? "card"}
			data-geolocation-timeout-ms={geolocationTimeoutMs ?? ""}
			data-pipeline={pipelineEnabled === false ? "held" : "on"}
		>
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
		mocks.dailyLivenessRequired = true
		mocks.dailyLivenessVerified = false
		mocks.refetchPresenceStatus.mockResolvedValue(undefined)
		mocks.capturePresence.mockReset()
		mocks.mobile = false
	})

	it("keeps location locked until today's liveness is complete", () => {
		render(
			<IenPresenceGate
				appointmentId="apt-1"
				role="principal"
				returnPath="/sign"
				onGateOpen={vi.fn()}
			/>
		)
		expect(screen.getByText("Today's liveness")).toBeTruthy()
		expect(screen.getByRole("button", { name: "Start liveness" })).toBeTruthy()
		expect(screen.getByTestId("location-gate")).toHaveTextContent("Location locked")
	})

	it("unlocks location when daily liveness is already complete", () => {
		mocks.dailyLivenessVerified = true
		render(
			<IenPresenceGate
				appointmentId="apt-1"
				role="principal"
				returnPath="/sign"
				onGateOpen={vi.fn()}
			/>
		)
		expect(screen.queryByRole("button", { name: "Start liveness" })).toBeNull()
		expect(screen.getByTestId("location-gate")).toHaveTextContent("Location unlocked")
		expect(screen.getByTestId("location-gate")).toHaveAttribute(
			"data-geolocation-timeout-ms",
			"60000"
		)
	})

	it("keeps the location pipeline held when the acknowledgment is unchecked", () => {
		mocks.dailyLivenessVerified = true
		render(
			<IenPresenceGate
				appointmentId="apt-1"
				role="principal"
				returnPath="/sign"
				onGateOpen={vi.fn()}
				attestation={{
					role: "principal",
					notarizationType: "acknowledgment",
					attestationText: "I acknowledge this document.",
					acknowledged: false,
					onAcknowledgedChange: vi.fn(),
					alreadyRecorded: false,
				}}
			/>
		)
		expect(screen.getByTestId("location-gate")).toHaveTextContent("Location unlocked")
		expect(screen.getByTestId("location-gate")).toHaveAttribute("data-pipeline", "held")
	})

	it("hides today's liveness and unlocks location when daily liveness is not required", () => {
		mocks.dailyLivenessRequired = false
		mocks.dailyLivenessVerified = false
		render(
			<IenPresenceGate
				appointmentId="apt-1"
				role="principal"
				returnPath="/sign"
				onGateOpen={vi.fn()}
			/>
		)
		expect(screen.queryByText("Today's liveness")).toBeNull()
		expect(screen.queryByRole("button", { name: "Start liveness" })).toBeNull()
		expect(screen.getByTestId("location-gate")).toHaveTextContent("Location unlocked")
		expect(screen.getByText(/confirm your location before opening the document/i)).toBeTruthy()
	})

	describe("phone layout (approved IEN mobile redesign)", () => {
		const attestation = {
			role: "principal" as const,
			notarizationType: "acknowledgment" as const,
			attestationText: "I acknowledge this document.",
			acknowledged: false,
			onAcknowledgedChange: vi.fn(),
			alreadyRecorded: false,
		}

		it("is flat: heading, statement, bare checkbox, then the location steps; no subtitle", () => {
			mocks.mobile = true
			mocks.dailyLivenessRequired = false
			render(
				<IenPresenceGate
					appointmentId="apt-1"
					role="principal"
					returnPath="/sign"
					onGateOpen={vi.fn()}
					attestation={attestation}
				/>
			)
			const page = screen.getByTestId("ien-presence-gate-mobile")
			expect(within(page).getByRole("heading", { level: 1 })).toBeInTheDocument()
			const flat = within(page).getByTestId("ien-attestation-flat")
			expect(within(flat).getByText("I acknowledge this document.")).toBeInTheDocument()
			expect(within(flat).getByRole("checkbox")).toBeInTheDocument()
			expect(screen.getByTestId("location-gate")).toHaveAttribute("data-variant", "steps")
			expect(screen.queryByText(/confirm your location before opening the document/i)).toBeNull()
		})

		it("desktop keeps the card layout and its subtitle", () => {
			mocks.dailyLivenessRequired = false
			render(
				<IenPresenceGate
					appointmentId="apt-1"
					role="principal"
					returnPath="/sign"
					onGateOpen={vi.fn()}
					attestation={attestation}
				/>
			)
			expect(screen.queryByTestId("ien-presence-gate-mobile")).toBeNull()
			expect(screen.queryByTestId("ien-attestation-flat")).toBeNull()
			expect(screen.getByTestId("location-gate")).toHaveAttribute("data-variant", "card")
			expect(screen.getByText(/confirm your location before opening the document/i)).toBeTruthy()
		})
	})
})
