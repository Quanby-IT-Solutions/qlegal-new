import type { Route } from "next"

import type { Appointment, UserProfile } from "@repo/contracts"

import { guestInviteIsOpen } from "@/features/notary-directory/lib/client-transaction-rows"

import { appointmentLobbyPath } from "./appointment-lobby-routes"
import {
	buildIenSignHref,
	canAccessMeetingLobby,
	viewerIsHybridIenBookingClient,
	viewerIsIenGuestInvitee,
	viewerIsInPersonIenBookingClient,
} from "./meeting-access"

export type ViewerSessionEntry = {
	href: Route
	/**
	 * "sign" opens `/ien-sign`; "join" opens the LiveKit lobby; "waiting" is an in-person guest
	 * the notary has not assigned to a document yet, sent to the appointment page.
	 */
	kind: "sign" | "join" | "waiting"
}

/**
 * Where "Join" / "Sign" should take this viewer for an appointment, or null when there is
 * nothing to open (finished, cancelled, not their turn to join yet).
 *
 * - Invited guest principal / witness: `/ien-sign` when their seat is in person (pure IEN or
 *   hybrid in-person), the lobby otherwise. Nothing once the invite is closed, or once they
 *   have signed (`viewerSigned`) on an IEN seat. An in-person guest not assigned to a document
 *   yet (`viewerAwaitingAssignment`) goes to the appointment page: the server refuses their
 *   attestation until the notary assigns them.
 * - Hybrid booking client who chose in person: `/ien-sign` as principal.
 * - Pure in-person (IEN) booking client: `/ien-sign` as principal while the session is live, or
 *   once the confirmed booking's start window opens (`canStart`).
 * - Everyone else: the lobby, when `canAccessMeetingLobby` allows it.
 */
export function viewerSessionEntry(
	appointment: Appointment,
	viewer: {
		userId: string | null | undefined
		role?: UserProfile["role"] | null
		/** The viewer already signed every document assigned to them. */
		viewerSigned?: boolean
		/** In-person guest invitee whom no document lists as a signer yet. */
		viewerAwaitingAssignment?: boolean
	}
): ViewerSessionEntry | null {
	if (appointment.viewerIsGuestInvitee === true) {
		if (!guestInviteIsOpen(appointment)) return null
		if (viewerIsIenGuestInvitee(appointment)) {
			if (viewer.viewerSigned) return null
			if (viewer.viewerAwaitingAssignment) {
				return { href: `/appointments/${appointment.id}` as Route, kind: "waiting" }
			}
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
	if (viewerIsInPersonIenBookingClient(appointment, viewer.userId)) {
		if (viewer.viewerSigned) return null
		const joinable =
			appointment.status === "in_session" ||
			(appointment.status === "confirmed" && appointment.canStart === true)
		if (!joinable) return null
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
