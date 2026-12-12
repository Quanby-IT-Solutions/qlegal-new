import type { Route } from "next"

import type { UserProfile } from "@repo/contracts"

/** Admin / ENA and firm-admin workflows use the `/admin/*` shell, not the site top nav. */
export function usesAdminAppointmentShell(role: UserProfile["role"] | null | undefined): boolean {
	// Operations Admin (`maxwell`) stays on the site shell: appointments are outside that allow-list.
	return role === "admin" || role === "super_admin" || role === "sub_org_admin"
}

export function appointmentLobbyPath(
	appointmentId: string,
	role?: UserProfile["role"] | null,
	options?: { adminShell?: boolean }
): Route {
	const useAdmin = options?.adminShell ?? usesAdminAppointmentShell(role)
	return (
		useAdmin ? `/admin/appointments/${appointmentId}/lobby` : `/appointments/${appointmentId}/lobby`
	) as Route
}

export type AppointmentLobbyReturnShell = "site" | "admin"

export function appointmentLobbyReturnShellFromPathname(
	pathname: string
): AppointmentLobbyReturnShell {
	return pathname.startsWith("/admin/appointments/") ? "admin" : "site"
}

/** Lets the appointment detail page skip the live-session lobby redirect. */
export const APPOINTMENT_FROM_QUERY = "from"
export const APPOINTMENT_FROM_LOBBY = "lobby"
export const APPOINTMENT_FROM_DETAILS = "details"

export function appointmentDetailPath(
	appointmentId: string,
	options?: { fromLobby?: boolean }
): Route {
	const path = `/appointments/${appointmentId}`
	if (options?.fromLobby) {
		return `${path}?${APPOINTMENT_FROM_QUERY}=${APPOINTMENT_FROM_LOBBY}` as Route
	}
	return path as Route
}

export function appointmentCameFromLobby(
	searchParams: URLSearchParams | null | undefined
): boolean {
	return searchParams?.get(APPOINTMENT_FROM_QUERY) === APPOINTMENT_FROM_LOBBY
}

export function appointmentLobbyCameFromDetails(
	searchParams: URLSearchParams | null | undefined
): boolean {
	return searchParams?.get(APPOINTMENT_FROM_QUERY) === APPOINTMENT_FROM_DETAILS
}

/** Lobby URL used when sending someone from the appointment detail page. */
export function appointmentLobbyPathFromDetails(
	appointmentId: string,
	role?: UserProfile["role"] | null,
	options?: { adminShell?: boolean }
): Route {
	const path = appointmentLobbyPath(appointmentId, role, options)
	const sep = path.includes("?") ? "&" : "?"
	return `${path}${sep}${APPOINTMENT_FROM_QUERY}=${APPOINTMENT_FROM_DETAILS}` as Route
}
