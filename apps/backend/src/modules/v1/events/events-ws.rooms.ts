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
