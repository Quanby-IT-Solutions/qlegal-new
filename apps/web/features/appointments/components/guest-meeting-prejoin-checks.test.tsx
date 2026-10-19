import * as React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { GuestMeetingPrejoinChecks } from "./guest-meeting-prejoin-checks"

vi.mock("@/features/appointments/api/session-guest.hooks", () => ({
	useLobbyCheckQuery: () => ({
		data: { kind: "identity_required", detail: "Complete identity verification" },
		isLoading: false,
		refetch: vi.fn(),
	}),
	lobbyCheckErrorMessage: () => "Complete identity verification",
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({
		data: { id: "apt-1", sessionMode: "hybrid", notarizationType: "jurat" },
		isLoading: false,
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: { identityStatus: "verified" }, isLoading: false }),
}))

vi.mock("@/features/kyc/components/profile-kyc-required-card", () => ({
	ProfileKycRequiredCard: () => null,
}))

vi.mock("@/features/appointments/lib/ren-session-attestation", () => ({
	renSessionAttestationRequired: () => false,
	roleNeedsRenAttestation: () => false,
}))

vi.mock("@/features/appointments/components/ren-session-attestation-panel", () => ({
	RenSessionAttestationPanel: () => null,
	useRenLobbyAttestationState: () => ({ acknowledged: false, onAcknowledgedChange: vi.fn() }),
}))

/** KYC and liveness pass instantly from cached state, as they do for a returning guest. */
vi.mock("./lobby-guest-kyc-check", () => ({
	LobbyGuestKycCheck: ({ onVerifiedChange }: { onVerifiedChange: (v: boolean) => void }) => {
		React.useEffect(() => onVerifiedChange(true), [onVerifiedChange])
		return null
	},
}))

vi.mock("./lobby-hyperverge-liveness-check", () => ({
	LobbyHypervergeLivenessCheck: ({
		onVerifiedChange,
	}: {
		onVerifiedChange: (v: boolean) => void
	}) => {
		React.useEffect(() => onVerifiedChange(true), [onVerifiedChange])
		return null
	},
}))

/** Like the real blocker: starts unverified and reports verified only once its check passes. */
vi.mock("@/features/sessions/components/lobby-location-blocker", () => ({
	LobbyLocationBlocker: ({ onVerifiedChange }: { onVerifiedChange: (v: boolean) => void }) => {
		React.useEffect(() => onVerifiedChange(false), [onVerifiedChange])
		return (
			<button type="button" onClick={() => onVerifiedChange(true)}>
				Location passes
			</button>
		)
	},
}))

describe("GuestMeetingPrejoinChecks", () => {
	it("does not report ready from a stale parent location flag after a failed join", () => {
		const onAllStepsReady = vi.fn()
		const onGeoVerifiedChange = vi.fn()

		render(
			<GuestMeetingPrejoinChecks
				appointmentId="apt-1"
				guestInviteToken="token"
				geoOk
				errorMessage="Guest lobby check failed: identity_required"
				onGeoVerifiedChange={onGeoVerifiedChange}
				onAllStepsReady={onAllStepsReady}
			/>
		)

		expect(onAllStepsReady).not.toHaveBeenCalledWith(true)
		expect(onGeoVerifiedChange).toHaveBeenLastCalledWith(false)
		expect(screen.getByText("Guest lobby check failed: identity_required")).toBeVisible()
	})

	it("reports ready once this visit's location check passes", () => {
		const onAllStepsReady = vi.fn()

		render(
			<GuestMeetingPrejoinChecks
				appointmentId="apt-1"
				guestInviteToken="token"
				geoOk
				onGeoVerifiedChange={vi.fn()}
				onAllStepsReady={onAllStepsReady}
			/>
		)
		fireEvent.click(screen.getByRole("button", { name: "Location passes" }))

		expect(onAllStepsReady).toHaveBeenLastCalledWith(true)
	})
})
