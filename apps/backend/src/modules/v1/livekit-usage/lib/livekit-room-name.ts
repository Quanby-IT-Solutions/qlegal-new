const APPOINTMENT_ROOM_RE = /^qlegal-apt-(.+)$/

/** Parses `qlegal-apt-{appointmentId}` LiveKit room names (commission hearings excluded). */
export function parseAppointmentIdFromRoomName(roomName: string): string | null {
	const match = roomName.match(APPOINTMENT_ROOM_RE)
	return match?.[1] ?? null
}
