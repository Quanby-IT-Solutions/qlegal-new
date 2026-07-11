import { and, eq, inArray } from "drizzle-orm"

import {
	appointments,
	livekitParticipantSessions,
	sessionRoomGuests,
	sessionRooms,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { billableMinutesFromSeconds } from "./livekit-billable-minutes"

type ParticipantRole = "enp" | "client" | "guest_signer" | "unknown"

export type RoomParticipantEstimate = {
	userId: string
	role: ParticipantRole
}

/**
 * When LiveKit webhooks were missed (localhost), infer attendees from appointment + guests
 * and bill each for the full room duration (conservative; matches typical 2-party REN).
 */
export async function reconcileParticipantSessionsFromRoom(
	sessionRoomId: string
): Promise<number> {
	const [room] = await db
		.select({
			id: sessionRooms.id,
			appointmentId: sessionRooms.appointmentId,
			startedAt: sessionRooms.startedAt,
			endedAt: sessionRooms.endedAt,
			enpUserId: appointments.enpUserId,
			clientUserId: appointments.clientUserId,
		})
		.from(sessionRooms)
		.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
		.where(eq(sessionRooms.id, sessionRoomId))
		.limit(1)

	if (!room?.endedAt) return 0

	const joinedAt = room.startedAt
	const leftAt = room.endedAt
	const durationSeconds = Math.max(0, Math.ceil((leftAt.getTime() - joinedAt.getTime()) / 1000))
	if (durationSeconds <= 0) return 0

	const billableMinutes = billableMinutesFromSeconds(durationSeconds)

	const existing = await db
		.select({ participantUserId: livekitParticipantSessions.participantUserId })
		.from(livekitParticipantSessions)
		.where(eq(livekitParticipantSessions.sessionRoomId, sessionRoomId))

	const existingUserIds = new Set(existing.map(r => r.participantUserId))

	const guests = await db
		.select({ userId: sessionRoomGuests.userId })
		.from(sessionRoomGuests)
		.where(eq(sessionRoomGuests.sessionRoomId, sessionRoomId))

	const estimates: RoomParticipantEstimate[] = []
	if (room.enpUserId) {
		estimates.push({ userId: room.enpUserId, role: "enp" })
	}
	if (room.clientUserId) {
		estimates.push({ userId: room.clientUserId, role: "client" })
	}
	for (const guest of guests) {
		if (!estimates.some(e => e.userId === guest.userId)) {
			estimates.push({ userId: guest.userId, role: "guest_signer" })
		}
	}

	const missing = estimates.filter(e => !existingUserIds.has(e.userId))
	if (missing.length === 0) return 0

	const now = new Date()
	for (const participant of missing) {
		await db.insert(livekitParticipantSessions).values({
			joinEventId: null,
			sessionRoomId,
			appointmentId: room.appointmentId,
			enpUserId: room.enpUserId,
			participantUserId: participant.userId,
			participantRole: participant.role,
			livekitParticipantSid: `reconcile:${participant.userId}`,
			joinedAt,
			leftAt,
			durationSeconds,
			billableMinutes,
			open: false,
			createdAt: now,
			updatedAt: now,
		})
	}

	return missing.length
}

/** Re-finalize rooms that have usage rows but no participant session spans. */
export async function listSessionRoomIdsNeedingReconcile(sessionRoomIds: string[]): Promise<string[]> {
	if (sessionRoomIds.length === 0) return []

	const withSessions = await db
		.selectDistinct({ sessionRoomId: livekitParticipantSessions.sessionRoomId })
		.from(livekitParticipantSessions)
		.where(inArray(livekitParticipantSessions.sessionRoomId, sessionRoomIds))

	const covered = new Set(withSessions.map(r => r.sessionRoomId))
	return sessionRoomIds.filter(id => !covered.has(id))
}
