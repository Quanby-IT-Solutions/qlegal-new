"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { useQueryClient } from "@tanstack/react-query"

import type { Appointment, JoinTokenPayload, UserProfile } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import {
	useAppointmentQuery,
	useAppointmentStatusMutation,
	useIssueJoinTokenMutation,
} from "@/features/appointments/api/appointments.hooks"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import { orpc } from "@/services/orpc/client"

import { canAccessMeetingLobby } from "../lib/meeting-access"

import { storeJoinPayload } from "../lib/livekit-join-storage"
import { LobbyGeolocationCheck } from "./lobby-geolocation-check"
import { LobbyHypervergeLivenessCheck } from "./lobby-hyperverge-liveness-check"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
const api = orpc as any

export function AppointmentLobbyContent({ appointmentId }: { appointmentId: string }) {
	const queryClient = useQueryClient()
	const router = useRouter()
	const q = useAppointmentQuery(appointmentId)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const startSession = useAppointmentStatusMutation()
	const issueJoin = useIssueJoinTokenMutation()
	const [geoOk, setGeoOk] = React.useState(false)
	const [identityOk, setIdentityOk] = React.useState(false)
	const [meetErr, setMeetErr] = React.useState<string | null>(null)

	const apt = q.data as Appointment | undefined

	if (q.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading appointment…</p>
	}
	if (q.isError || !apt) {
		return (
			<div className="space-y-4">
				<p className="text-destructive text-sm">We could not load this appointment.</p>
				<Link href={"/appointments" as Route} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}

	if (!canAccessMeetingLobby(apt)) {
		return (
			<div className="space-y-4">
				<p className="text-muted-foreground text-sm">
					The lobby is only available once this booking is confirmed, or while the session is in progress.
				</p>
				<Link href={"/appointments" as Route} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading your profile…</p>
	}

	if (profile && !kycVerified) {
		return (
			<div className="mx-auto flex max-w-2xl flex-col gap-6">
				<ProfileKycRequiredCard
					profile={profile}
					context="lobby"
					backHref={"/appointments" as Route}
					backLabel="Back to appointments"
				/>
			</div>
		)
	}

	const meetingApt = apt
	const busy = startSession.isPending || issueJoin.isPending

	async function enterMeeting() {
		try {
			setMeetErr(null)
			if (meetingApt.status === "confirmed") {
				await startSession.mutateAsync({ id: appointmentId, status: "in_session" })
				await queryClient.fetchQuery({
					...api.appointment.get.queryOptions({ input: { id: appointmentId } }),
				})
			}
			const join = (await issueJoin.mutateAsync(appointmentId)) as JoinTokenPayload
			storeJoinPayload(appointmentId, join)
			router.push(`/appointments/${appointmentId}/meeting` as Route)
		} catch (e) {
			setMeetErr(
				getOrpcMutationErrorMessage(
					e,
					"Could not open the meeting. Check API LiveKit settings, identity requirements, and try again."
				)
			)
		}
	}

	return (
		<div className="mx-auto flex max-w-2xl flex-col gap-6">
			<div>
				<Link
					href={"/appointments" as Route}
					className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2 mb-2 inline-flex")}
				>
					← Appointments
				</Link>
				<h1 className="text-lg font-semibold tracking-tight">Session lobby</h1>
				<p className="text-muted-foreground text-sm">
					Confirm each step below before opening the encrypted meeting room.
				</p>
			</div>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Title</CardTitle>
					<CardDescription>Subject of this booking.</CardDescription>
				</CardHeader>
				<CardContent>
					<p className="text-sm font-medium">{meetingApt.title}</p>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Participants</CardTitle>
					<CardDescription>Parties joining this booking.</CardDescription>
				</CardHeader>
				<CardContent className="space-y-2 text-sm">
					<div className="flex justify-between gap-4">
						<span className="text-muted-foreground">Client</span>
						<span className="text-end font-medium">{meetingApt.clientName}</span>
					</div>
					<div className="flex justify-between gap-4">
						<span className="text-muted-foreground">Electronic Notary Public</span>
						<span className="text-end font-medium">{meetingApt.enpName}</span>
					</div>
				</CardContent>
			</Card>

			<LobbyHypervergeLivenessCheck appointmentId={appointmentId} onVerifiedChange={setIdentityOk} />

			<LobbyGeolocationCheck onVerifiedChange={setGeoOk} />

			{meetErr && <p className="text-destructive text-sm">{meetErr}</p>}

			<div className="flex flex-wrap gap-3">
				<Button disabled={busy || !geoOk || !identityOk} type="button" onClick={() => void enterMeeting()}>
					{busy ? "Preparing meeting…" : "Enter encrypted meeting"}
				</Button>
			</div>
		</div>
	)
}
