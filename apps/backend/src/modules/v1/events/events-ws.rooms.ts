export function userRoom(userId: string): string {
	return `user:${userId}`
}

export function sessionRoom(roomId: string): string {
	return `session:${roomId}`
}

export function dmRoom(conversationId: string): string {
	return `dm:${conversationId}`
}

/** Staff half of a shared team thread (T-008 §6.2): staff-projected frames only. */
export function staffDmRoom(conversationId: string): string {
	return `dm:${conversationId}:staff`
}

/** Customer half of a shared team thread (T-008 §6.2): team-aliased frames only. */
export function customerDmRoom(conversationId: string): string {
	return `dm:${conversationId}:customer`
}

export function isStaffDmRoom(room: string): boolean {
	return room.startsWith("dm:") && room.endsWith(":staff")
}

/**
 * T-008 review M2: a DM socket sits in exactly one audience room, picked from its user's DB role
 * at join time. Staff-projected frames go only to the staff room, client frames only to the
 * customer room, so a socket never receives the other audience's copy.
 */
export function dmAudienceRoom(conversationId: string, viewerIsStaff: boolean): string {
	return viewerIsStaff ? staffDmRoom(conversationId) : customerDmRoom(conversationId)
}

/** The conversation id of an audience room (`dm:<id>:staff|customer`), else null. */
export function dmAudienceRoomConversationId(room: string): string | null {
	const match = /^dm:(.+):(staff|customer)$/.exec(room)
	return match ? match[1]! : null
}
