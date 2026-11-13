import * as React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { GuestMeetingPrejoinChecks } from "./guest-meeting-prejoin-checks"

const mocks = vi.hoisted(() => ({
	lobby: {
		kind: "identity_required" as "identity_required" | "ok",
		detail: "Complete identity verification",
		guestKycComplete: false,
	},
}))

vi.mock("@/features/appointments/api/session-guest.hooks", () => ({
	useLobbyCheckQuery: () => ({
		data: mocks.lobby,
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

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({ data: [], isLoading: false }),
}))

vi.mock("@/features/appointments/api/ien-attestation.hooks", () => ({
	useRecordAppointmentIenAttestationMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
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

/** Starts not ready and reports ready only once the camera and microphone check passes. */
vi.mock("@/features/sessions/components/lobby-media-check", () => ({
	LobbyMediaCheck: ({ onReadyChange }: { onReadyChange: (ready: boolean) => void }) => {
		React.useEffect(() => onReadyChange(false), [onReadyChange])
		return (
			<button type="button" onClick={() => onReadyChange(true)}>
				Camera and microphone pass
			</button>
		)
	},
}))

describe("GuestMeetingPrejoinChecks", () => {
	beforeEach(() => {
		mocks.lobby = {
			kind: "identity_required",
			detail: "Complete identity verification",
			guestKycComplete: false,
		}
	})

	it("does not report ready while the server still requires government ID verification", () => {
		const onAllStepsReady = vi.fn()

		render(
			<GuestMeetingPrejoinChecks
				appointmentId="apt-1"
				guestInviteToken="token"
				errorMessage="Guest lobby check failed: identity_required"
				onAllStepsReady={onAllStepsReady}
			/>
		)

		expect(onAllStepsReady).not.toHaveBeenCalledWith(true)
		expect(screen.getByText("Guest lobby check failed: identity_required")).toBeVisible()
	})

	it("reports ready without any location step once the server confirms identity and the camera check passes", () => {
		mocks.lobby = {
			kind: "ok",
			detail: "Complete identity verification",
			guestKycComplete: true,
		}
		const onAllStepsReady = vi.fn()

		render(
			<GuestMeetingPrejoinChecks
				appointmentId="apt-1"
				guestInviteToken="token"
				onAllStepsReady={onAllStepsReady}
			/>
		)
		fireEvent.click(screen.getByRole("button", { name: "Camera and microphone pass" }))

		expect(screen.queryByText(/location/i)).toBeNull()
		expect(onAllStepsReady).toHaveBeenLastCalledWith(true)
	})
})
