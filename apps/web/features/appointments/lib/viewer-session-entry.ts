import type { Route } from "next"

import type { Appointment, UserProfile } from "@repo/contracts"

import { guestInviteIsOpen } from "@/features/notary-directory/lib/client-transaction-rows"

import { appointmentLobbyPath } from "./appointment-lobby-routes"
import {
	buildIenSignHref,
	canAccessMeetingLobby,
	viewerIsHybridIenBookingClient,
	viewerIsIenGuestInvitee,
} from "./meeting-access"

export type ViewerSessionEntry = {
	href: Route
	/** "sign" opens `/ien-sign`; "join" opens the LiveKit lobby. */
	kind: "sign" | "join"
}

/**
 * Where "Join" / "Sign" should take this viewer for an appointment, or null when there is
 * nothing to open (finished, cancelled, not their turn to join yet).
 *
 * - Invited guest principal / witness: `/ien-sign` when their seat is in person (pure IEN or
 *   hybrid in-person), the lobby otherwise. Nothing once the invite is closed, or once they
 *   have signed (`viewerSigned`) on an IEN seat.
 * - Hybrid booking client who chose in person: `/ien-sign` as principal.
 * - Everyone else: the lobby, when `canAccessMeetingLobby` allows it.
 */
export function viewerSessionEntry(
	appointment: Appointment,
	viewer: {
		userId: string | null | undefined
		role?: UserProfile["role"] | null
		/** The viewer already signed every document assigned to them. */
		viewerSigned?: boolean
	}
): ViewerSessionEntry | null {
	if (appointment.viewerIsGuestInvitee === true) {
		if (!guestInviteIsOpen(appointment)) return null
		if (viewerIsIenGuestInvitee(appointment)) {
			if (viewer.viewerSigned) return null
			const role = appointment.viewerInviteRole === "principal" ? "principal" : "witness"
			return {
				href: buildIenSignHref({ appointmentId: appointment.id, role }) as Route,
				kind: "sign",
			}
		}
		return { href: appointmentLobbyPath(appointment.id, viewer.role), kind: "join" }
	}
	if (viewerIsHybridIenBookingClient(appointment, viewer.userId)) {
		if (viewer.viewerSigned) return null
		if (appointment.status !== "confirmed" && appointment.status !== "in_session") return null
		return {
			href: buildIenSignHref({ appointmentId: appointment.id, role: "principal" }) as Route,
			kind: "sign",
		}
	}
	if (canAccessMeetingLobby(appointment, { viewerUserId: viewer.userId })) {
		return { href: appointmentLobbyPath(appointment.id, viewer.role), kind: "join" }
	}
	return null
}
