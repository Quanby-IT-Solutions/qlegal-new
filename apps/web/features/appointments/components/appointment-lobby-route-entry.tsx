"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter, useSearchParams } from "next/navigation"

import {
	AppointmentLobbyContent,
	AppointmentLobbySkeleton,
} from "@/features/appointments/components/appointment-lobby-content"
import { appointmentLobbyCameFromDetails } from "@/features/appointments/lib/appointment-lobby-routes"
import {
	buildGuestMeetingPath,
	readGuestInviteTokenFromSearchParams,
} from "@/features/appointments/lib/guest-session-url"

export function AppointmentLobbyRouteEntry({
	appointmentId,
	adminShell = false,
}: {
	appointmentId: string
	adminShell?: boolean
}) {
	const router = useRouter()
	const searchParams = useSearchParams()
	const guestInviteToken = readGuestInviteTokenFromSearchParams(searchParams)
	const cameFromDetails = appointmentLobbyCameFromDetails(searchParams)

	React.useEffect(() => {
		if (!guestInviteToken) return
		router.replace(buildGuestMeetingPath(appointmentId, guestInviteToken) as Route)
	}, [appointmentId, guestInviteToken, router])

	if (guestInviteToken) {
		return <AppointmentLobbySkeleton />
	}

	return (
		<AppointmentLobbyContent
			appointmentId={appointmentId}
			adminShell={adminShell}
			cameFromDetails={cameFromDetails}
		/>
	)
}
