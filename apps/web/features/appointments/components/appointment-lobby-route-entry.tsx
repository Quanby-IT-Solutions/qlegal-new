"use client"

import { useSearchParams } from "next/navigation"

import {
	AppointmentLobbyContent,
} from "@/features/appointments/components/appointment-lobby-content"
import { appointmentLobbyCameFromDetails } from "@/features/appointments/lib/appointment-lobby-routes"
import { readGuestInviteTokenFromSearchParams } from "@/features/appointments/lib/guest-session-url"

export function AppointmentLobbyRouteEntry({
	appointmentId,
	adminShell = false,
}: {
	appointmentId: string
	adminShell?: boolean
}) {
	const searchParams = useSearchParams()
	const guestInviteToken = readGuestInviteTokenFromSearchParams(searchParams)
	const cameFromDetails = appointmentLobbyCameFromDetails(searchParams)

	// Invited principals/witnesses get the same Session lobby as the booking client.
	return (
		<AppointmentLobbyContent
			appointmentId={appointmentId}
			guestInviteToken={guestInviteToken}
			adminShell={adminShell}
			cameFromDetails={cameFromDetails}
		/>
	)
}
