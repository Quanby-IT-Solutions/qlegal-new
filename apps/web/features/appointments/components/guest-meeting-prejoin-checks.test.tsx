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

/** KYC passes instantly from cached state, as it does for a returning guest. */
vi.mock("./lobby-guest-kyc-check", () => ({
	LobbyGuestKycCheck: ({ onVerifiedChange }: { onVerifiedChange: (v: boolean) => void }) => {
		React.useEffect(() => onVerifiedChange(true), [onVerifiedChange])
		return null
	},
}))

/** Like the real blocker: starts unverified and reports verified only once its check passes. */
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
	beforeEach(() => {
		mocks.lobby = {
			kind: "identity_required",
			detail: "Complete identity verification",
			guestKycComplete: false,
		}
	})

	it("does not report ready while the server still requires government ID verification", () => {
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
		expect(screen.queryByRole("button", { name: "Location passes" })).toBeNull()
		expect(screen.getByText("Guest lobby check failed: identity_required")).toBeVisible()
	})

	it("reports ready once this visit's location check passes after the server confirms identity", () => {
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
				geoOk
				onGeoVerifiedChange={vi.fn()}
				onAllStepsReady={onAllStepsReady}
			/>
		)
		fireEvent.click(screen.getByRole("button", { name: "Location passes" }))
		fireEvent.click(screen.getByRole("button", { name: "Camera and microphone pass" }))

		expect(onAllStepsReady).toHaveBeenLastCalledWith(true)
	})

	it("keeps the prejoin shell and shows joining copy while the meeting opens", () => {
		mocks.lobby = {
			kind: "ok",
			detail: "Complete identity verification",
			guestKycComplete: true,
		}

		render(
			<GuestMeetingPrejoinChecks
				appointmentId="apt-1"
				guestInviteToken="token"
				geoOk
				joining
				onGeoVerifiedChange={vi.fn()}
				onAllStepsReady={vi.fn()}
			/>
		)

		expect(screen.getByRole("heading", { name: "Join live session" })).toBeVisible()
		expect(screen.getByText("Joining meeting…")).toBeVisible()
		expect(
			screen.getByText("Checks complete. Opening the encrypted meeting…")
		).toBeVisible()
	})

	it("blocks auto-ready while a join error is showing and offers Retry", () => {
		mocks.lobby = {
			kind: "ok",
			detail: "Complete identity verification",
			guestKycComplete: true,
		}
		const onAllStepsReady = vi.fn()
		const onRetryJoin = vi.fn()

		render(
			<GuestMeetingPrejoinChecks
				appointmentId="apt-1"
				guestInviteToken="token"
				geoOk
				errorMessage="Could not open the meeting — check your connection and tap Retry."
				onRetryJoin={onRetryJoin}
				onGeoVerifiedChange={vi.fn()}
				onAllStepsReady={onAllStepsReady}
			/>
		)
		fireEvent.click(screen.getByRole("button", { name: "Location passes" }))
		fireEvent.click(screen.getByRole("button", { name: "Camera and microphone pass" }))

		expect(onAllStepsReady).not.toHaveBeenCalledWith(true)
		expect(onAllStepsReady).toHaveBeenCalledWith(false)
		fireEvent.click(screen.getByRole("button", { name: "Retry" }))
		expect(onRetryJoin).toHaveBeenCalledTimes(1)
	})
})
