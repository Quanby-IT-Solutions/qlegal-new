import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { EnpLocationAnchorCard } from "./enp-location-anchor-card"

const hooks = vi.hoisted(() => ({
	attested: false,
	anchorReady: false,
	autoVerify: true,
	preview: "Before me personally appeared the principal.",
	record: vi.fn(async () => {}),
	refetch: vi.fn(async () => {}),
	capture: vi.fn(async () => {}),
}))

vi.mock("@/core/hooks/use-mobile", () => ({ useIsMobile: () => true }))

vi.mock("@/features/appointments/api/ien-attestation.hooks", () => ({
	useListAppointmentIenAttestationsQuery: () => ({
		data: {
			attestations: [],
			requiredRoles: ["enp", "principal"],
			attestationRequired: true,
			signingMode: "live",
			viewerEnpSessionAttested: hooks.attested,
		},
		isPending: false,
		refetch: hooks.refetch,
	}),
	usePreviewAppointmentIenAttestationQuery: () => ({
		data: { content: hooks.preview },
		isPending: false,
	}),
	useRecordAppointmentIenAttestationMutation: () => ({
		mutateAsync: hooks.record,
		isPending: false,
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { dailyLivenessRequired: false },
		isPending: false,
	}),
}))

vi.mock("@/features/appointments/api/session-presence.hooks", () => ({
	useEnpAnchorStatusQuery: () => ({
		data: { anchorCaptured: hooks.anchorReady, anchorFresh: hooks.anchorReady },
		refetch: hooks.refetch,
	}),
	useCaptureEnpAnchorMutation: () => ({ mutateAsync: hooks.capture }),
}))

vi.mock("@/features/appointments/components/daily-liveness-session-gate", () => ({
	DailyLivenessSessionGate: () => <div>Today&apos;s liveness</div>,
}))

vi.mock("@/features/sessions/components/lobby-location-blocker", async () => {
	const React = await import("react")
	return {
		LobbyLocationBlocker: ({
			onVerifiedChange,
			onVerifiedLocationChange,
		}: {
			onVerifiedChange: (verified: boolean) => void
			onVerifiedLocationChange?: (location: {
				latitude: number
				longitude: number
				accuracyMeters?: number
			}) => void
		}) => {
			React.useEffect(() => {
				if (!hooks.autoVerify) return
				onVerifiedLocationChange?.({ latitude: 14.6, longitude: 121, accuracyMeters: 10 })
				onVerifiedChange(true)
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, [])
			return <div>Confirm anchor location</div>
		},
	}
})

afterEach(() => vi.clearAllMocks())

beforeEach(() => {
	hooks.attested = false
	hooks.anchorReady = false
	hooks.autoVerify = true
	hooks.preview = "Before me personally appeared the principal."
	// Like the real request, the save takes a moment before the anchor status reads fresh.
	hooks.capture.mockImplementation(async () => {
		await new Promise(resolve => setTimeout(resolve, 20))
		hooks.anchorReady = true
	})
})

function renderSheet(props: { onOpenChange?: () => void; onContinueToEnpSeal?: () => void } = {}) {
	return render(
		<EnpLocationAnchorCard
			appointmentId="apt-1"
			documentFileId="file-1"
			requireEnpAttestation
			notarizationType="acknowledgment"
			signerCount="individual"
			returnPath="/ien-session"
			enabled
			open
			onOpenChange={props.onOpenChange ?? vi.fn()}
			continueToEnpSeal={false}
			onContinueToEnpSeal={props.onContinueToEnpSeal ?? vi.fn()}
			onReady={vi.fn()}
		/>
	)
}

describe("EnpLocationAnchorCard (mobile sheet)", () => {
	it("renders a bottom sheet with a plain statement and gates Confirm location on the checkbox", async () => {
		const user = userEvent.setup()
		renderSheet()

		expect(screen.getByTestId("enp-location-sheet")).toBeInTheDocument()
		expect(screen.getByText("Before me personally appeared the principal.")).toBeInTheDocument()
		expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Confirm notarial certification" })
		).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Confirm location" })).toBeDisabled()
		expect(screen.getByText("Tick the acknowledgment to continue.")).toBeInTheDocument()

		await user.click(screen.getByRole("checkbox"))
		expect(screen.getByRole("button", { name: "Confirm location" })).toBeEnabled()
	})

	it("chains the certification and the location check from one tap, then closes", async () => {
		const user = userEvent.setup()
		const onOpenChange = vi.fn()
		renderSheet({ onOpenChange })

		await user.click(screen.getByRole("checkbox"))
		await user.click(screen.getByRole("button", { name: "Confirm location" }))

		await waitFor(() =>
			expect(hooks.record).toHaveBeenCalledWith(
				expect.objectContaining({ id: "apt-1", documentFileId: "file-1", role: "enp" })
			)
		)
		await waitFor(() =>
			expect(hooks.capture).toHaveBeenCalledWith(
				expect.objectContaining({ appointmentId: "apt-1", latitude: 14.6, longitude: 121 })
			)
		)
		await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
	})

	it("shows the location error inline and Try again re-runs only the location check", async () => {
		const user = userEvent.setup()
		hooks.capture.mockRejectedValueOnce(new Error("VPN detected"))
		renderSheet()

		await user.click(screen.getByRole("checkbox"))
		await user.click(screen.getByRole("button", { name: "Confirm location" }))

		const retry = await screen.findByRole("button", { name: "Try again" })
		expect(screen.getByRole("alert")).toHaveTextContent(/./)
		expect(
			screen.getByText("Certification is already saved. Only the location check runs again.")
		).toBeInTheDocument()
		expect(hooks.record).toHaveBeenCalledTimes(1)

		await user.click(retry)
		await waitFor(() => expect(hooks.capture).toHaveBeenCalledTimes(2))
		expect(hooks.record).toHaveBeenCalledTimes(1)
	})

	it("renders placeholder inputs inside the scrolling body", () => {
		hooks.preview = "Done at {{VENUE}} this day."
		renderSheet()

		const body = screen.getByTestId("enp-location-sheet-body")
		expect(body).toContainElement(screen.getByRole("textbox", { name: "Venue" }))
	})
})
