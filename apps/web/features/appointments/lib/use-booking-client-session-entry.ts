"use client"

import * as React from "react"

import type { Appointment, UserProfile } from "@repo/contracts"

import { useGuestInviteSigningStates } from "@/features/appointments/components/ien-guest-session-status-card"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

import { useAppointmentRequesterOnly } from "./use-appointment-requester-only"
import { viewerSessionEntry, type ViewerSessionEntry } from "./viewer-session-entry"

/**
 * Where the booking client's "Join session" goes from a transactions surface (row menu, side
 * panel), or null while there is nothing to open: not the booking client, identity not verified,
 * IEN signing already done, or a confirmed booking whose start window has not opened
 * (`canStart`). A live (in session) booking is joinable: `canStart` is only a confirmed-booking
 * flag and is false once the session started.
 */
export function useBookingClientSessionEntry(
	appointment: Appointment | null | undefined,
	enabled = true
): ViewerSessionEntry | null {
	const profileQ = useAuthProfileMeQuery()
	// A booking client who ticked "I'm not a signer" on every document has no session to join.
	const { bookingClientRequesterOnly } = useAppointmentRequesterOnly(appointment)
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const live = appointment?.status === "in_session" || appointment?.status === "confirmed"
	const list = React.useMemo(
		() =>
			enabled && appointment && live && !appointment.viewerIsGuestInvitee ? [appointment] : [],
		[appointment, enabled, live]
	)
	const states = useGuestInviteSigningStates(list, { poll: false })
	if (!appointment || list.length === 0 || !kycVerified || bookingClientRequesterOnly) return null
	const state = states.get(appointment.id)
	const entry = viewerSessionEntry(appointment, {
		userId: appointment.clientId,
		role: "client",
		viewerSigned: state === "signed" || state === "notarized",
	})
	if (!entry) return null
	const joinable =
		entry.kind === "sign" || appointment.status === "in_session" || appointment.canStart === true
	return joinable ? entry : null
}
