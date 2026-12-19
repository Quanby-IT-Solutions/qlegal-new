import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useGeolocation } from "@/core/hooks/use-geolocation"
import {
	isTrustedServerIpForWebrtc,
	useWebrtcLeakDetection,
} from "@/core/hooks/use-webrtc-leak-detection"
import {
	useLobbyLocationStatusQuery,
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
	useLobbyLocationStatusQuery: vi.fn(() => ({ data: { verified: false }, isPending: false })),
	useLocationVerification: vi.fn(),
	useQuickVpnCheck: vi.fn(),
	// Used by VpnDetectedDialog's report action; needs no query client here.
	useDisputeVpnBlock: () => ({ mutate: vi.fn(), isPending: false }),
}))

const mockUseGeolocation = vi.mocked(useGeolocation)
const mockUseWebrtcLeakDetection = vi.mocked(useWebrtcLeakDetection)
const mockUseLocationVerification = vi.mocked(useLocationVerification)
const mockUseQuickVpnCheck = vi.mocked(useQuickVpnCheck)
const mockUseLobbyLocationStatusQuery = vi.mocked(useLobbyLocationStatusQuery)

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
		vi.mocked(isTrustedServerIpForWebrtc).mockReturnValue(false)
	})

	it("says the acknowledgment is next when liveness is complete and the pipeline is held", () => {
		mockUseQuickVpnCheck.mockReturnValue({
			vpnCheckResult: null,
			browserPublicIp: null,
			isChecking: false,
			performVpnCheck,
			resetVpnCheck,
		})
		mockUseGeolocation.mockReturnValue({
			position: null,
			bestPosition: null,
			error: null,
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		} as ReturnType<typeof useGeolocation>)
		render(
			<LobbyLocationBlocker
				appointmentId="apt-1"
				role="client"
				livenessVerified
				pipelineEnabled={false}
				onVerifiedChange={vi.fn()}
			/>
		)
		expect(screen.getByText("Waiting for the acknowledgment…")).toBeTruthy()
		expect(screen.queryByText("Waiting for liveness verification…")).toBeNull()
		expect(performVpnCheck).not.toHaveBeenCalled()
	})

	it("submits a low-accuracy fix for Philippines verification", async () => {
		mockUseLobbyLocationStatusQuery.mockReturnValue({
			data: { verified: false },
			isPending: false,
		} as ReturnType<typeof useLobbyLocationStatusQuery>)
		mockUseQuickVpnCheckPassed()
		const geoState = {
			position: mockPosition(850),
			bestPosition: mockPosition(850),
			error: null,
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		}
		mockUseGeolocation.mockImplementation(() => geoState)

		renderLobby()

		await waitFor(() => {
			expect(verifyLocationMutate).toHaveBeenCalledWith(
				expect.objectContaining({ accuracyMeters: 850 }),
				expect.any(Object)
			)
		})
	})

	it("submits the best observed fix after acquisition timeout", async () => {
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

		await waitFor(() => {
			expect(verifyLocationMutate).toHaveBeenCalledWith(
				expect.objectContaining({ accuracyMeters: 650 }),
				expect.any(Object)
			)
		})
	})

	it("shows the browser location control when permission is denied", async () => {
		mockUseQuickVpnCheckPassed()
		mockUseGeolocation.mockReturnValue({
			position: null,
			bestPosition: null,
			error: {
				code: 1,
				message: "denied",
				PERMISSION_DENIED: 1,
				POSITION_UNAVAILABLE: 2,
				TIMEOUT: 3,
			},
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		})

		renderLobby()

		expect(await screen.findByRole("button", { name: "Use precise location" })).toBeVisible()
		expect(screen.getByText("Location is turned off")).toBeVisible()
		expect(
			screen.queryByRole("heading", { name: "Location Permission Denied" })
		).not.toBeInTheDocument()
	})

	it("increments the geolocation cycle when no GPS fix is available", async () => {
		mockUseQuickVpnCheckPassed()
		mockUseGeolocation.mockReturnValue({
			position: null,
			bestPosition: null,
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

	it("submits the best observed accuracy without waiting for a better fix", async () => {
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
		await waitFor(() => {
			expect(verifyLocationMutate).toHaveBeenCalledWith(
				expect.objectContaining({ accuracyMeters: 430 }),
				expect.any(Object)
			)
		})
	})

	it("skips quick VPN when skipVpnCheck is set and still verifies GPS", async () => {
		mockUseQuickVpnCheck.mockReturnValue({
			vpnCheckResult: null,
			browserPublicIp: null,
			isChecking: false,
			performVpnCheck,
			resetVpnCheck,
		})
		mockUseGeolocation.mockReturnValue({
			position: mockPosition(50),
			bestPosition: mockPosition(50),
			error: null,
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		})

		render(
			<LobbyLocationBlocker
				appointmentId="apt-consultation"
				role="client"
				livenessVerified
				skipVpnCheck
				requiresPriorLiveness={false}
				onVerifiedChange={vi.fn()}
			/>
		)

		await waitFor(() => {
			expect(verifyLocationMutate).toHaveBeenCalledWith(
				expect.objectContaining({
					appointmentId: "apt-consultation",
					accuracyMeters: 50,
				}),
				expect.any(Object)
			)
		})
		expect(performVpnCheck).not.toHaveBeenCalled()
		expect(screen.queryByText(/VPN or proxy detected/i)).not.toBeInTheDocument()
		expect(screen.getByText(/verify you are in the Philippines/i)).toBeVisible()
		expect(screen.queryByText(/check for VPN/i)).not.toBeInTheDocument()
	})

	it("continues to GPS when the quick check only warns", async () => {
		mockUseQuickVpnCheck.mockReturnValue({
			vpnCheckResult: {
				checked: true,
				isVpn: false,
				decision: "warn",
				gateMode: "gps_first",
				reputationFlagged: true,
				warning:
					"We couldn't confirm your location from your network. We'll check with your device location instead.",
			},
			browserPublicIp: "203.0.113.10",
			isChecking: false,
			performVpnCheck,
			resetVpnCheck,
		})
		mockUseGeolocation.mockReturnValue({
			position: mockPosition(40),
			bestPosition: mockPosition(40),
			error: null,
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		})

		renderLobby()

		expect(await screen.findByText(/we'll check with your device location instead/i)).toBeVisible()
		await waitFor(() => {
			expect(verifyLocationMutate).toHaveBeenCalled()
		})
		expect(mockUseGeolocation).toHaveBeenCalledWith(expect.any(Object), true)
		expect(
			screen.queryByRole("heading", { name: /couldn't match your network/i })
		).not.toBeInTheDocument()
	})

	it("keeps a strict hard block from starting GPS", async () => {
		mockUseQuickVpnCheck.mockReturnValue({
			vpnCheckResult: {
				checked: true,
				isVpn: true,
				decision: "block",
				gateMode: "strict",
				ipInfo: { org: "Example VPN", country: "SG" },
			},
			browserPublicIp: "203.0.113.10",
			isChecking: false,
			performVpnCheck,
			resetVpnCheck,
		})
		mockUseGeolocation.mockReturnValue({
			position: null,
			bestPosition: null,
			error: null,
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		})

		renderLobby()

		expect(
			await screen.findByRole("heading", { name: /couldn't match your network/i })
		).toBeVisible()
		expect(mockUseGeolocation).toHaveBeenCalledWith(expect.any(Object), false)
		expect(verifyLocationMutate).not.toHaveBeenCalled()
	})

	it("hard-blocks a confirmed VPN when GPS is denied", async () => {
		const onVerifiedChange = vi.fn()
		mockUseQuickVpnCheck.mockReturnValue({
			vpnCheckResult: {
				checked: true,
				isVpn: false,
				decision: "warn",
				gateMode: "gps_first",
				reason: "confirmed_vpn",
				reputationFlagged: true,
				ipInfo: { org: "Cloudflare WARP", country: "SG" },
			},
			browserPublicIp: "203.0.113.10",
			isChecking: false,
			performVpnCheck,
			resetVpnCheck,
		})
		mockUseGeolocation.mockReturnValue({
			position: null,
			bestPosition: null,
			error: {
				code: 1,
				message: "denied",
				PERMISSION_DENIED: 1,
				POSITION_UNAVAILABLE: 2,
				TIMEOUT: 3,
			},
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		})

		render(
			<LobbyLocationBlocker
				appointmentId="apt-1"
				role="client"
				livenessVerified
				onVerifiedChange={onVerifiedChange}
			/>
		)

		expect(
			await screen.findByRole("heading", { name: /couldn't confirm your device location/i })
		).toBeVisible()
		expect(verifyLocationMutate).not.toHaveBeenCalled()
		expect(onVerifiedChange).not.toHaveBeenCalledWith(true)
		expect(screen.queryByRole("button", { name: "Use precise location" })).not.toBeInTheDocument()
	})

	it("keeps the location prompt when GPS is denied without a confirmed VPN", async () => {
		mockUseQuickVpnCheck.mockReturnValue({
			vpnCheckResult: {
				checked: true,
				isVpn: false,
				decision: "warn",
				gateMode: "gps_first",
				reason: "reputation_flag",
				reputationFlagged: true,
			},
			browserPublicIp: "203.0.113.10",
			isChecking: false,
			performVpnCheck,
			resetVpnCheck,
		})
		mockUseGeolocation.mockReturnValue({
			position: null,
			bestPosition: null,
			error: {
				code: 1,
				message: "denied",
				PERMISSION_DENIED: 1,
				POSITION_UNAVAILABLE: 2,
				TIMEOUT: 3,
			},
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		})

		renderLobby()

		expect(await screen.findByRole("button", { name: "Use precise location" })).toBeVisible()
		expect(
			screen.queryByRole("heading", { name: /couldn't confirm your device location/i })
		).not.toBeInTheDocument()
	})

	it("does not hard-block a GPS-PH warning when WebRTC sees another address", async () => {
		vi.mocked(isTrustedServerIpForWebrtc).mockReturnValue(true)
		verifyLocationMutate.mockImplementation((_input, opts) => {
			opts.onSuccess({
				allowed: true,
				reason: "in_philippines",
				gateMode: "gps_first",
				vpnDecision: "warn",
				clientIp: "203.0.113.10",
				details: { isInPhilippines: true, countryCode: "PH" },
				ipApiDetails: {
					checked: true,
					isProxy: true,
					countryCode: "SG",
					isp: "Cloudflare",
					org: "Cloudflare WARP",
				},
				vpnDetails: { proxy: "yes", type: "VPN", isocode: "SG", organisation: "Cloudflare WARP" },
			})
		})
		mockUseQuickVpnCheck.mockReturnValue({
			vpnCheckResult: {
				checked: true,
				isVpn: false,
				decision: "warn",
				gateMode: "gps_first",
				reason: "confirmed_vpn",
				warning:
					"We couldn't confirm your location from your network. We'll check with your device location instead.",
			},
			browserPublicIp: "203.0.113.10",
			isChecking: false,
			performVpnCheck,
			resetVpnCheck,
		})
		mockUseGeolocation.mockReturnValue({
			position: mockPosition(40),
			bestPosition: mockPosition(40),
			error: null,
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		})
		mockUseWebrtcLeakDetection.mockReturnValue({
			isLeaking: true,
			leakedIps: ["198.51.100.10"],
			expectedIp: "203.0.113.10",
			isLoading: false,
		})
		const onVerifiedChange = vi.fn()

		render(
			<LobbyLocationBlocker
				appointmentId="apt-1"
				role="client"
				livenessVerified
				onVerifiedChange={onVerifiedChange}
			/>
		)

		await waitFor(() => {
			expect(onVerifiedChange).toHaveBeenCalledWith(true)
		})
		expect(
			screen.queryByRole("heading", { name: /couldn't match your network/i })
		).not.toBeInTheDocument()
		expect(
			screen.queryByRole("heading", { name: /outside the Philippines/i })
		).not.toBeInTheDocument()
	})

	describe("steps variant (phone acknowledge page)", () => {
		const deniedGeo = {
			position: null,
			bestPosition: null,
			error: {
				code: 1,
				message: "denied",
				PERMISSION_DENIED: 1,
				POSITION_UNAVAILABLE: 2,
				TIMEOUT: 3,
			},
			isLoading: false,
			isTimedOut: false,
			clearWatch: vi.fn(),
		}

		it("shows two waiting rows, dimmed, while the acknowledgment holds the pipeline", () => {
			mockUseQuickVpnCheckPassed()
			mockUseGeolocation.mockReturnValue({ ...deniedGeo, error: null })
			render(
				<LobbyLocationBlocker
					appointmentId="apt-1"
					role="client"
					livenessVerified
					pipelineEnabled={false}
					variant="steps"
					onVerifiedChange={vi.fn()}
				/>
			)
			const section = screen.getByTestId("lobby-location-steps")
			expect(section).toHaveAttribute("data-state", "idle")
			expect(screen.getByRole("heading", { name: "Confirm your location" })).toBeVisible()
			const steps = screen.getAllByTestId("lobby-location-step")
			expect(steps.map(step => step.textContent)).toEqual([
				"Network check",
				"GPS in the Philippines",
			])
			expect(steps.every(step => step.getAttribute("data-state") === "wait")).toBe(true)
			expect(screen.queryByText("Waiting for the acknowledgment…")).toBeNull()
			expect(performVpnCheck).not.toHaveBeenCalled()
		})

		it("marks GPS as Location off and offers the browser control when permission is denied", async () => {
			mockUseQuickVpnCheckPassed()
			mockUseGeolocation.mockReturnValue(deniedGeo)
			render(
				<LobbyLocationBlocker
					appointmentId="apt-1"
					role="client"
					livenessVerified
					variant="steps"
					onVerifiedChange={vi.fn()}
				/>
			)
			expect(await screen.findByRole("button", { name: "Use precise location" })).toBeVisible()
			const [network, gps] = screen.getAllByTestId("lobby-location-step")
			expect(network).toHaveAttribute("data-state", "done")
			expect(network).toHaveTextContent("Passed")
			expect(gps).toHaveAttribute("data-state", "failed")
			expect(gps).toHaveTextContent("Location off")
		})

		it("the default card variant is unchanged", () => {
			mockUseQuickVpnCheckPassed()
			mockUseGeolocation.mockReturnValue({ ...deniedGeo, error: null })
			renderLobby()
			expect(screen.queryByTestId("lobby-location-steps")).toBeNull()
		})
	})

	it("reuses a same-day passed Philippines check without prompting GPS", async () => {
		mockUseLobbyLocationStatusQuery.mockReturnValue({
			data: {
				verified: true,
				verifiedAt: new Date().toISOString(),
				reusedFromToday: true,
				result: {
					allowed: true,
					reason: "in_philippines",
					details: { isInPhilippines: true, countryCode: "PH" },
				},
			},
			isPending: false,
		} as ReturnType<typeof useLobbyLocationStatusQuery>)
		const onVerifiedChange = vi.fn()
		render(
			<LobbyLocationBlocker
				appointmentId="apt-reuse-1"
				role="client"
				livenessVerified
				onVerifiedChange={onVerifiedChange}
			/>
		)
		await waitFor(() => expect(onVerifiedChange).toHaveBeenCalledWith(true))
		expect(
			screen.getByText(/Location verified earlier today — reused for this session/i)
		).toBeInTheDocument()
		expect(verifyLocationMutate).not.toHaveBeenCalled()
	})
})
