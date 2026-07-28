"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"

import type { Appointment, LobbyCheckResult, UserProfile } from "@repo/contracts"

import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { useLobbyCheckQuery } from "@/features/appointments/api/session-guest.hooks"
import {
	RenSessionAttestationPanel,
	useRenLobbyAttestationState,
} from "@/features/appointments/components/ren-session-attestation-panel"
import {
	renSessionAttestationRequired,
	roleNeedsRenAttestation,
} from "@/features/appointments/lib/ren-session-attestation"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { LobbyLocationBlocker } from "@/features/sessions/components/lobby-location-blocker"

import { LobbyGuestKycCheck } from "./lobby-guest-kyc-check"
import { LobbyHypervergeLivenessCheck } from "./lobby-hyperverge-liveness-check"

interface GuestMeetingPrejoinChecksProps {
	appointmentId: string
	guestInviteToken: string
	geoOk: boolean
	errorMessage?: string | null
	onGeoVerifiedChange: (verified: boolean) => void
	onAllStepsReady: (ready: boolean) => void
}

function GuestMeetingBrandHeader() {
	return (
		<div className="flex items-center gap-2.5">
			<span className="relative size-8 shrink-0">
				<Image
					src={LANDING_BRAND.logoSrc3dGold}
					alt=""
					width={32}
					height={32}
					className="size-8 object-contain dark:hidden"
					aria-hidden
				/>
				<Image
					src={LANDING_BRAND.logoSrc3dLight}
					alt=""
					width={32}
					height={32}
					className="hidden size-8 object-contain dark:block"
					aria-hidden
				/>
			</span>
			<div className="min-w-0 leading-tight">
				<p className="landing-display text-foreground truncate text-sm font-semibold tracking-tight">
					{LANDING_BRAND.name}
				</p>
				<p className="text-accent truncate text-[10px] font-semibold tracking-[0.14em] uppercase">
					Encrypted meeting
				</p>
			</div>
		</div>
	)
}

function lobbyOk(result: LobbyCheckResult | undefined) {
	return result?.kind === "ok" ? result : null
}

export function GuestMeetingPrejoinChecks({
	appointmentId,
	guestInviteToken,
	geoOk,
	errorMessage,
	onGeoVerifiedChange,
	onAllStepsReady,
}: GuestMeetingPrejoinChecksProps) {
	const lobbyQ = useLobbyCheckQuery({
		appointmentId,
		guestInviteToken,
	})
	const aptQ = useAppointmentQuery(appointmentId)
	const apt = aptQ.data as Appointment | undefined
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const ok = lobbyOk(lobbyQ.data)
	const [localLivenessOk, setLocalLivenessOk] = React.useState(false)
	const [localKycOk, setLocalKycOk] = React.useState(false)

	const intendedRole = ok?.guestIntendedRole
	// Guest invites often omit/default intended role; treat unknown as witness so the
	// lobby statement matches typical witness email invites. Signing role may still be
	// assigned later — lobby ack is participant-scoped and skips the meeting re-prompt.
	const attestationRole = intendedRole === "principal" ? "principal" : "witness"
	const witnessInvite = intendedRole !== "principal"
	const kycComplete = ok?.guestKycComplete === true || localKycOk
	const livenessComplete = ok?.guestLivenessComplete === true || localLivenessOk

	const attestationNeeded = Boolean(
		apt &&
		renSessionAttestationRequired(apt) &&
		roleNeedsRenAttestation({
			role: attestationRole,
			notarizationType: apt.notarizationType,
		})
	)
	const { acknowledged: attestationAcknowledged, onAcknowledgedChange: onAttestationChange } =
		useRenLobbyAttestationState(appointmentId, attestationRole, attestationNeeded)
	const attestationOk = !attestationNeeded || attestationAcknowledged

	const refreshLobby = React.useCallback(() => {
		void lobbyQ.refetch()
	}, [lobbyQ])

	React.useEffect(() => {
		if (ok?.guestKycComplete) setLocalKycOk(true)
		if (ok?.guestLivenessComplete) setLocalLivenessOk(true)
	}, [ok?.guestKycComplete, ok?.guestLivenessComplete])

	React.useEffect(() => {
		onAllStepsReady(kycComplete && livenessComplete && geoOk && attestationOk)
	}, [attestationOk, kycComplete, geoOk, livenessComplete, onAllStepsReady])

	if (lobbyQ.isLoading || profileQ.isLoading || aptQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading session checks…</p>
	}

	if (!witnessInvite && !kycComplete && profile) {
		return (
			<div className="mx-auto max-w-lg space-y-4 px-4 py-8">
				<GuestMeetingBrandHeader />
				<h1 className="landing-display text-lg font-semibold tracking-tight">Join live session</h1>
				<ProfileKycRequiredCard
					profile={profile}
					context="lobby"
					backHref={"/dashboard" as Route}
					backLabel="Back to dashboard"
				/>
			</div>
		)
	}

	return (
		<div className="mx-auto max-w-lg space-y-4 px-4 py-8">
			<GuestMeetingBrandHeader />
			<h1 className="landing-display text-lg font-semibold tracking-tight">Join live session</h1>
			<p className="text-muted-foreground text-sm">
				{witnessInvite
					? "Complete identity verification, acknowledgment, liveness, and location here — then you will enter the meeting automatically."
					: "Complete the checks below, then you will enter the meeting automatically."}
			</p>

			{witnessInvite && !kycComplete ? (
				<LobbyGuestKycCheck
					serverKycComplete={ok?.guestKycComplete}
					onVerifiedChange={verified => {
						setLocalKycOk(verified)
						if (verified) refreshLobby()
					}}
					onRefreshStatus={refreshLobby}
				/>
			) : null}

			{kycComplete && !livenessComplete ? (
				<LobbyHypervergeLivenessCheck
					appointmentId={appointmentId}
					guestInviteToken={guestInviteToken}
					onVerifiedChange={verified => {
						setLocalLivenessOk(verified)
						if (verified) refreshLobby()
					}}
				/>
			) : null}

			{kycComplete && livenessComplete && attestationNeeded && apt ? (
				<RenSessionAttestationPanel
					appointmentId={appointmentId}
					role={attestationRole}
					notarizationType={apt.notarizationType}
					sessionMode={apt.sessionMode}
					signingMode="live"
					acknowledged={attestationAcknowledged}
					onAcknowledgedChange={onAttestationChange}
					compact
				/>
			) : null}

			{kycComplete && livenessComplete && attestationOk ? (
				<LobbyLocationBlocker
					appointmentId={appointmentId}
					role="guest_signer"
					livenessVerified
					onVerifiedChange={onGeoVerifiedChange}
				/>
			) : null}

			{errorMessage ? <p className="text-destructive text-sm">{errorMessage}</p> : null}

			{intendedRole === "witness" ? (
				<p className="text-muted-foreground text-xs">
					Invited as a witness. The notary will assign your signer role on documents after you join.
				</p>
			) : null}
		</div>
	)
}
