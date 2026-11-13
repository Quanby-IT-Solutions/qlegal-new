import { readFileSync } from "node:fs"
import { join } from "node:path"
import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnpLocationAnchorCard } from "./enp-location-anchor-card"

const mocks = vi.hoisted(() => ({
	captureAnchor: vi.fn(),
	livenessVerified: false,
}))

vi.mock("@/features/appointments/api/session-presence.hooks", () => ({
	useCaptureEnpAnchorMutation: () => ({ mutateAsync: mocks.captureAnchor }),
}))

vi.mock("@/features/appointments/components/daily-liveness-session-gate", async () => {
	const React = await import("react")
	return {
		DailyLivenessSessionGate: ({
			onVerifiedChange,
		}: {
			onVerifiedChange: (v: boolean) => void
		}) => {
			React.useEffect(() => onVerifiedChange(mocks.livenessVerified), [onVerifiedChange])
			return <div>liveness gate</div>
		},
	}
})

vi.mock("@/features/sessions/components/background-location-capture", () => ({
	BackgroundLocationCapture: ({
		enabled,
		onLocation,
	}: {
		enabled: boolean
		onLocation?: (l: { latitude: number; longitude: number; verified: boolean }) => void
	}) => (
		<button
			type="button"
			data-testid="background-location"
			data-enabled={String(enabled)}
			onClick={() => onLocation?.({ latitude: 14.5, longitude: 121, verified: false })}
		>
			background location
		</button>
	),
}))

function renderCard(onReady = vi.fn()) {
	render(<EnpLocationAnchorCard appointmentId="apt-1" returnPath="/x" enabled onReady={onReady} />)
	return onReady
}

describe("EnpLocationAnchorCard never blocks on location", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.livenessVerified = false
	})

	it("is ready as soon as liveness passes, with no location captured", async () => {
		mocks.livenessVerified = true
		const onReady = renderCard()

		await waitFor(() => expect(onReady).toHaveBeenLastCalledWith(true))
		expect(mocks.captureAnchor).not.toHaveBeenCalled()
		expect(screen.getByText("Identity confirmed")).toBeInTheDocument()
	})

	it("is not ready before liveness, and starts no location capture until then", () => {
		const onReady = renderCard()

		expect(onReady).toHaveBeenLastCalledWith(false)
		expect(screen.getByTestId("background-location")).toHaveAttribute("data-enabled", "false")
	})

	it("saves the background location as the anchor", async () => {
		mocks.livenessVerified = true
		mocks.captureAnchor.mockResolvedValue({})
		renderCard()

		screen.getByTestId("background-location").click()

		await waitFor(() =>
			expect(mocks.captureAnchor).toHaveBeenCalledWith({
				appointmentId: "apt-1",
				latitude: 14.5,
				longitude: 121,
				accuracyMeters: undefined,
			})
		)
	})

	it("shows no error, retry or blocking UI when saving the anchor fails", async () => {
		mocks.livenessVerified = true
		mocks.captureAnchor.mockRejectedValue(new Error("Verify your location before capturing"))
		const onReady = renderCard()

		screen.getByTestId("background-location").click()
		await waitFor(() => expect(mocks.captureAnchor).toHaveBeenCalled())

		expect(screen.queryByRole("alert")).toBeNull()
		expect(screen.queryByRole("button", { name: /retry/i })).toBeNull()
		expect(onReady).toHaveBeenLastCalledWith(true)
	})

	it("no longer mounts the blocking lobby location component", () => {
		const source = readFileSync(join(__dirname, "enp-location-anchor-card.tsx"), "utf8")
		expect(source).not.toContain("LobbyLocationBlocker")
	})
})
