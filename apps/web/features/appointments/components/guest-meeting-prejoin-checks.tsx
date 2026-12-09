"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import {
	defaultSignerAppearance,
	type Appointment,
	type LobbyCheckResult,
	type UserProfile,
} from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { useRecordAppointmentIenAttestationMutation } from "@/features/appointments/api/ien-attestation.hooks"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"
import {
	lobbyCheckErrorMessage,
	useLobbyCheckQuery,
} from "@/features/appointments/api/session-guest.hooks"
import {
	RenSessionAttestationPanel,
	useRenLobbyAttestationState,
} from "@/features/appointments/components/ren-session-attestation-panel"
import {
	renSessionAttestationRequired,
	roleNeedsRenAttestation,
} from "@/features/appointments/lib/ren-session-attestation"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { LobbyLocationBlocker } from "@/features/sessions/components/lobby-location-blocker"
import { LobbyMediaCheck } from "@/features/sessions/components/lobby-media-check"

import { buildGuestMeetingPath } from "../lib/guest-session-url"
import { viewerIsIenGuestInvitee } from "../lib/meeting-access"
import { GuestInviteAccountMismatch } from "./guest-invite-account-mismatch"
import { IenGuestSessionStatusCard } from "./ien-guest-session-status-card"
import { LobbyGuestKycCheck } from "./lobby-guest-kyc-check"

interface GuestMeetingPrejoinChecksProps {
	appointmentId: string
	/** Email invite token when present; omitted for Transactions invitees. */
	guestInviteToken?: string | null
	geoOk: boolean
	errorMessage?: string | null
	/** True while the lobby is minting a join token / navigating into the meeting. */
	joining?: boolean
	/** Manual re-attempt after a join-token failure; keeps passed media/location/ack state. */
	onRetryJoin?: () => void
	onGeoVerifiedChange: (verified: boolean) => void
	onAllStepsReady: (ready: boolean) => void
}

function lobbyOk(result: LobbyCheckResult | undefined) {
	return result?.kind === "ok" ? result : null
}

export function GuestMeetingPrejoinChecks({
	appointmentId,
	guestInviteToken = null,
	geoOk,
	errorMessage,
	joining = false,
	onRetryJoin,
	onGeoVerifiedChange,
	onAllStepsReady,
}: GuestMeetingPrejoinChecksProps) {
	const trimmedGuestToken = guestInviteToken?.trim() || undefined
	const lobbyQ = useLobbyCheckQuery({
		appointmentId,
		guestInviteToken: trimmedGuestToken,
	})
	const aptQ = useAppointmentQuery(appointmentId)
	const apt = aptQ.data as Appointment | undefined
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const recordAttestation = useRecordAppointmentIenAttestationMutation()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const ok = lobbyOk(lobbyQ.data)
	const [mediaOk, setMediaOk] = React.useState(false)
	/**
	 * Only true after this visit's LobbyLocationBlocker reports verified. The parent's `geoOk` can
	 * still be true from an earlier attempt, so it must not open the meeting on its own.
	 */
	const [locationVerified, setLocationVerified] = React.useState(false)
	const [attestPersistErr, setAttestPersistErr] = React.useState<string | null>(null)
	const persistedAttestRef = React.useRef(false)

	const onLocationVerifiedChange = React.useCallback(
		(verified: boolean) => {
			setLocationVerified(verified)
			onGeoVerifiedChange(verified)
		},
		[onGeoVerifiedChange]
	)

	const partyRole =
		ok?.participantRole === "enp" || ok?.participantRole === "client" ? ok.participantRole : null

	const intendedRole = ok?.guestIntendedRole
	// Guest invites often omit/default intended role; treat unknown as witness so the
	// lobby statement matches typical witness email invites.
	const attestationRole = intendedRole === "principal" ? "principal" : "witness"
	const witnessInvite = intendedRole !== "principal"
	/**
	 * A cached profile flag is not enough. Acknowledgment and location stay locked until this
	 * lobby check is ok and the server reports guestKycComplete.
	 */
	const kycComplete = ok?.guestKycComplete === true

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
	const [attestPersisted, setAttestPersisted] = React.useState(false)

	const documentSigningMode = React.useMemo(() => {
		const rows = (attachmentsQ.data as { signingMode?: string }[] | undefined) ?? []
		if (rows.some(r => r.signingMode === "pre_signed")) return "pre_signed" as const
		return "live" as const
	}, [attachmentsQ.data])
	const attestationDocumentIds = React.useMemo(
		() =>
			(
				(attachmentsQ.data as
					| { fileObjectId: string; quicksignProjectId?: string | null; signingMode?: string }[]
					| undefined) ?? []
			)
				.filter(a => Boolean(a.quicksignProjectId) || a.signingMode === "pre_signed")
				.map(a => a.fileObjectId),
		[attachmentsQ.data]
	)

	const refetchLobby = lobbyQ.refetch
	const refreshLobby = React.useCallback(() => {
		void refetchLobby()
	}, [refetchLobby])

	const onKycVerifiedChange = React.useCallback(
		(verified: boolean) => {
			if (verified) refreshLobby()
		},
		[refreshLobby]
	)

	/** Persist lobby ack to ienNotarialAttestations so ENP pre_signed signing is not blocked. */
	React.useEffect(() => {
		if (!attestationNeeded) {
			setAttestPersisted(true)
			return
		}
		if (!attestationAcknowledged) {
			setAttestPersisted(false)
			return
		}
		if (persistedAttestRef.current || !attestationDocumentIds.length) return

		persistedAttestRef.current = true
		setAttestPersisted(false)
		setAttestPersistErr(null)
		void (async () => {
			try {
				for (const documentFileId of attestationDocumentIds) {
					await recordAttestation.mutateAsync({
						id: appointmentId,
						documentFileId,
						role: attestationRole,
						acknowledged: true,
					})
				}
				setAttestPersisted(true)
			} catch (e) {
				persistedAttestRef.current = false
				setAttestPersisted(false)
				setAttestPersistErr(
					getOrpcMutationErrorMessage(e, "Could not record your notarial acknowledgment.")
				)
			}
		})()
	}, [
		appointmentId,
		attestationDocumentIds,
		attestationAcknowledged,
		attestationNeeded,
		attestationRole,
		recordAttestation,
	])

	React.useEffect(() => {
		// Parties must not complete the guest-signer pipeline.
		if (partyRole) {
			onAllStepsReady(false)
			return
		}
		// A join-token failure must not auto-ready again (checks still look passed from cache).
		if (errorMessage) {
			onAllStepsReady(false)
			return
		}
		onAllStepsReady(
			kycComplete &&
				locationVerified &&
				geoOk &&
				attestationOk &&
				mediaOk &&
				(!attestationNeeded ||
					(!attachmentsQ.isLoading && (!attestationDocumentIds.length || attestPersisted))) &&
				!attestPersistErr
		)
	}, [
		attestPersistErr,
		attestationOk,
		errorMessage,
		geoOk,
		attestationDocumentIds.length,
		attestationNeeded,
		attestPersisted,
		attachmentsQ.isLoading,
		kycComplete,
		locationVerified,
		mediaOk,
		onAllStepsReady,
		partyRole,
	])

	if (lobbyQ.isLoading || profileQ.isLoading || aptQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading session checks…</p>
	}

	if (lobbyQ.data?.kind === "guest_invite_wrong_account") {
		return (
			<GuestInviteAccountMismatch
				appointmentId={appointmentId}
				guestInviteToken={trimmedGuestToken}
				invitedEmailMasked={lobbyQ.data.invitedEmailMasked}
				inviteeHasAccount={lobbyQ.data.inviteeHasAccount}
			/>
		)
	}

	if (partyRole) {
		const lobbyHref = `/appointments/${appointmentId}/lobby` as Route
		return (
			<div className="mx-auto max-w-lg space-y-4 px-4 py-8">
				<h1 className="text-lg font-semibold tracking-tight">Join live session</h1>
				<p className="text-sm leading-relaxed">
					{ok?.openedGuestInviteLink
						? "You opened a guest invite link, which is for other invited participants. "
						: "This guest invite link is only for outside witnesses and other non-party participants. "}
					You are the {partyRole === "enp" ? "notary" : "principal"} on this meeting — open your
					session lobby to join instead.
				</p>
				<Link href={lobbyHref} className={buttonVariants()}>
					Open session lobby
				</Link>
				{errorMessage ? <p className="text-destructive text-sm">{errorMessage}</p> : null}
			</div>
		)
	}

	const lobbyErr = lobbyCheckErrorMessage(lobbyQ.data)
	const blockingLobby =
		lobbyQ.data &&
		lobbyQ.data.kind !== "ok" &&
		lobbyQ.data.kind !== "identity_required" &&
		lobbyQ.data.kind !== "unauthenticated"

	// In-person (IEN) invitees on a hybrid session are never admitted to the live room, so the
	// API answers forbidden (or ended once the notary closes the session). They are legitimate
	// signers: show where they stand — usually "Notarization completed" — instead of access denied.
	if (
		blockingLobby &&
		apt &&
		viewerIsIenGuestInvitee(apt) &&
		(lobbyQ.data?.kind === "forbidden" ||
			lobbyQ.data?.kind === "session_ended" ||
			lobbyQ.data?.kind === "wrong_status")
	) {
		return (
			<div className="mx-auto max-w-lg space-y-4 px-4 py-8">
				<h1 className="text-lg font-semibold tracking-tight">Your notarization</h1>
				<IenGuestSessionStatusCard appointment={apt} />
			</div>
		)
	}

	if (blockingLobby && lobbyErr) {
		return (
			<div className="mx-auto max-w-lg space-y-4 px-4 py-8">
				<h1 className="text-lg font-semibold tracking-tight">Join live session</h1>
				<p className="text-destructive text-sm">{lobbyErr}</p>
			</div>
		)
	}

	if (!witnessInvite && !kycComplete && profile) {
		return (
			<div className="mx-auto max-w-lg space-y-4 px-4 py-8">
				<h1 className="text-lg font-semibold tracking-tight">Join live session</h1>
				<LobbyMediaCheck onReadyChange={setMediaOk} />
				<ProfileKycRequiredCard
					profile={profile}
					context="lobby"
					returnTo={
						trimmedGuestToken
							? buildGuestMeetingPath(appointmentId, trimmedGuestToken)
							: `/appointments/${appointmentId}/meeting`
					}
					backHref={"/dashboard" as Route}
					backLabel="Back to dashboard"
				/>
			</div>
		)
	}

	return (
		<div className="mx-auto max-w-lg space-y-4 px-4 py-8">
			<h1 className="text-lg font-semibold tracking-tight">Join live session</h1>
			<p className="text-muted-foreground text-sm">
				{joining
					? "Checks complete. Opening the encrypted meeting…"
					: witnessInvite
						? "Allow your camera and microphone, then complete identity verification, acknowledgment, and location. You will enter the meeting automatically."
						: "Allow your camera and microphone, then complete the checks below. You will enter the meeting automatically."}
			</p>

			{joining ? (
				<p className="text-muted-foreground text-sm font-medium" aria-live="polite">
					Joining meeting…
				</p>
			) : null}

			<LobbyMediaCheck onReadyChange={setMediaOk} release={joining} />

			{witnessInvite && !kycComplete ? (
				<LobbyGuestKycCheck
					serverKycComplete={ok?.guestKycComplete}
					onVerifiedChange={onKycVerifiedChange}
					onRefreshStatus={refreshLobby}
				/>
			) : null}

			{kycComplete && attestationNeeded && apt ? (
				<RenSessionAttestationPanel
					appointmentId={appointmentId}
					role={attestationRole}
					notarizationType={apt.notarizationType}
					sessionMode={apt.sessionMode}
					signingMode={documentSigningMode}
					appearanceMode={
						apt.sessionMode === "hybrid"
							? defaultSignerAppearance({
									sessionMode: "hybrid",
									isAppointmentClient: false,
									clientPreferredAppearance: apt.clientAppearanceMode,
								})
							: undefined
					}
					acknowledged={attestationAcknowledged}
					onAcknowledgedChange={onAttestationChange}
					compact
					disabled={joining}
				/>
			) : null}

			{kycComplete && attestationOk ? (
				<LobbyLocationBlocker
					appointmentId={appointmentId}
					role="guest_signer"
					livenessVerified
					requiresPriorLiveness={false}
					onVerifiedChange={onLocationVerifiedChange}
				/>
			) : null}

			{errorMessage ? (
				<div className="space-y-2">
					<p className="text-destructive text-sm">{errorMessage}</p>
					{onRetryJoin && !joining ? (
						<Button type="button" variant="outline" size="sm" onClick={onRetryJoin}>
							Retry
						</Button>
					) : null}
				</div>
			) : null}
			{attestPersistErr ? <p className="text-destructive text-sm">{attestPersistErr}</p> : null}
			{!errorMessage && lobbyQ.data?.kind === "identity_required" && !kycComplete ? (
				<p className="text-muted-foreground text-sm">{lobbyErr}</p>
			) : null}

			{intendedRole === "witness" ? (
				<p className="text-muted-foreground text-xs">
					Invited as a witness. The notary will assign your signer role on documents after you join.
				</p>
			) : null}
		</div>
	)
}
