import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useGeolocation } from "@/core/hooks/use-geolocation"
import { useWebrtcLeakDetection } from "@/core/hooks/use-webrtc-leak-detection"
import {
	useLocationVerification,
	useQuickVpnCheck,
} from "@/features/sessions/api/location-verification.hooks"

import { LobbyLocationBlocker } from "./lobby-location-blocker"

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/core/hooks/use-geolocation", () => ({
	useGeolocation: vi.fn(),
}))

vi.mock("@/core/hooks/use-webrtc-leak-detection", () => ({
	isTrustedServerIpForWebrtc: vi.fn(() => false),
	useWebrtcLeakDetection: vi.fn(),
}))

vi.mock("@/features/sessions/api/location-verification.hooks", () => ({
	useLocationVerification: vi.fn(),
	useQuickVpnCheck: vi.fn(),
	// Used by VpnDetectedDialog's report action; needs no query client here.
	useDisputeVpnBlock: () => ({ mutate: vi.fn(), isPending: false }),
}))

const mockUseGeolocation = vi.mocked(useGeolocation)
const mockUseWebrtcLeakDetection = vi.mocked(useWebrtcLeakDetection)
const mockUseLocationVerification = vi.mocked(useLocationVerification)
const mockUseQuickVpnCheck = vi.mocked(useQuickVpnCheck)

const verifyLocationMutate = vi.fn()
const performVpnCheck = vi.fn(async () => ({ checked: true, isVpn: false }))
const resetVpnCheck = vi.fn()

function mockPosition(accuracy: number): GeolocationPosition {
	return {
		coords: {
			latitude: 14.6,
			longitude: 121.0,
			accuracy,
			altitude: null,
			altitudeAccuracy: null,
			heading: null,
			speed: null,
			toJSON: () => ({}),
		},
		timestamp: Date.now(),
		toJSON: () => ({}),
	} as GeolocationPosition
}

function mockUseQuickVpnCheckPassed() {
	mockUseQuickVpnCheck.mockReturnValue({
		vpnCheckResult: { checked: true, isVpn: false },
		browserPublicIp: "203.0.113.10",
		isChecking: false,
		performVpnCheck,
		resetVpnCheck,
	})
}

function renderLobby() {
	return render(
		<LobbyLocationBlocker
			appointmentId="apt-1"
			role="client"
			livenessVerified
			onVerifiedChange={vi.fn()}
		/>
	)
}

describe("LobbyLocationBlocker", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mockUseLocationVerification.mockReturnValue({
			verifyLocation: { mutate: verifyLocationMutate },
		} as unknown as ReturnType<typeof useLocationVerification>)
		mockUseWebrtcLeakDetection.mockReturnValue({
			isLeaking: false,
			leakedIps: [],
			expectedIp: null,
			isLoading: false,
		})
	})

	it("waits through a low-accuracy fix and verifies once accuracy becomes acceptable", async () => {
		mockUseQuickVpnCheckPassed()
		let geoState = {
			position: mockPosition(850),
			bestPosition: mockPosition(850),
			error: null,
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		}
		mockUseGeolocation.mockImplementation(() => geoState)

		const { rerender } = renderLobby()
		expect(verifyLocationMutate).not.toHaveBeenCalled()

		geoState = {
			position: mockPosition(95),
			bestPosition: mockPosition(95),
			error: null,
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		}
		rerender(
			<LobbyLocationBlocker
				appointmentId="apt-1"
				role="client"
				livenessVerified
				onVerifiedChange={vi.fn()}
			/>
		)

		await waitFor(() => {
			expect(verifyLocationMutate).toHaveBeenCalledWith(
				expect.objectContaining({ accuracyMeters: 95 }),
				expect.any(Object)
			)
		})
	})

	it("shows gps_accuracy_low after acquisition timeout with best observed accuracy", async () => {
		mockUseQuickVpnCheckPassed()
		mockUseGeolocation.mockReturnValue({
			position: mockPosition(650),
			bestPosition: mockPosition(650),
			error: null,
			isLoading: false,
			isTimedOut: true,
			clearWatch: vi.fn(),
		})

		renderLobby()

		expect(verifyLocationMutate).not.toHaveBeenCalled()
		expect(await screen.findByText(/GPS Accuracy Too Low/i)).toBeInTheDocument()
		expect(screen.getByText(/650/)).toBeInTheDocument()
	})

	it("increments the geolocation cycle when retrying after low accuracy", async () => {
		mockUseQuickVpnCheckPassed()
		mockUseGeolocation.mockReturnValue({
			position: mockPosition(650),
			bestPosition: mockPosition(650),
			error: null,
			isLoading: false,
			isTimedOut: true,
			clearWatch: vi.fn(),
		})

		renderLobby()
		await userEvent.click(await screen.findByRole("button", { name: /try again/i }))

		await waitFor(() => {
			expect(mockUseGeolocation).toHaveBeenLastCalledWith(
				expect.objectContaining({ cycle: 1 }),
				true
			)
		})
	})

	it("does not immediately reuse a stale timeout after retry starts a new acquisition", async () => {
		mockUseQuickVpnCheckPassed()
		let cycleOneCalls = 0
		mockUseGeolocation.mockImplementation(options => {
			if (options?.cycle === 1) {
				cycleOneCalls += 1
				if (cycleOneCalls > 1) {
					return {
						position: null,
						bestPosition: null,
						error: null,
						isLoading: true,
						isTimedOut: false,
						clearWatch: vi.fn(),
					}
				}
			}

			return {
				position: mockPosition(650),
				bestPosition: mockPosition(650),
				error: null,
				isLoading: false,
				isTimedOut: true,
				clearWatch: vi.fn(),
			}
		})

		renderLobby()
		await userEvent.click(await screen.findByRole("button", { name: /try again/i }))

		await waitFor(() => {
			expect(screen.queryByText(/GPS Accuracy Too Low/i)).not.toBeInTheDocument()
		})
		expect(verifyLocationMutate).not.toHaveBeenCalled()
	})

	it("shows best observed accuracy while waiting for a better fix", () => {
		mockUseQuickVpnCheckPassed()
		mockUseGeolocation.mockReturnValue({
			position: mockPosition(430),
			bestPosition: mockPosition(430),
			error: null,
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		})

		renderLobby()
		expect(screen.getByText(/Accuracy improving/i)).toHaveTextContent("430")
	})
})
