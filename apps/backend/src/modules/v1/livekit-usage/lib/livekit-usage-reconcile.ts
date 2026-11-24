import { and, eq, inArray } from "drizzle-orm"

import {
	appointments,
	livekitParticipantSessions,
	sessionRoomGuests,
	sessionRooms,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { billableMinutesFromSeconds } from "./livekit-billable-minutes"

/** The database or an open transaction on it. */
export type DbExecutor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0]

type ParticipantRole = "enp" | "client" | "guest_signer" | "unknown"

export type RoomParticipantEstimate = {
	userId: string
	role: ParticipantRole
}

/**
 * Grace window allowed past the scheduled meeting end when estimating a webhook-less span
 * (meetings often run a little over the shared REN time limit).
 */
const RECONCILE_GRACE_MS = 30 * 60_000
/**
 * Absolute hard cap on a reconciled span. Without webhooks we only know when the room row
 * was opened/closed; a stale room left open (or a room name reused across sessions) must not
 * bill the idle hours in between. LiveKit only counts actual connected time.
 */
const RECONCILE_MAX_DURATION_MS = 2 * 60 * 60_000

/**
 * Clamp the reconciled `started_at → ended_at` span so idle time can't be billed:
 * - to `meetingEndsAt + grace` when the REN time limit is known, and
 * - to an absolute hard cap from the room start as a backstop.
 */
export function cappedReconcileLeftAt(
	startedAt: Date,
	endedAt: Date,
	meetingEndsAt: Date | null
): Date {
	let capped = endedAt
	if (meetingEndsAt) {
		const scheduledCap = new Date(meetingEndsAt.getTime() + RECONCILE_GRACE_MS)
		if (capped.getTime() > scheduledCap.getTime()) capped = scheduledCap
	}
	const hardCap = new Date(startedAt.getTime() + RECONCILE_MAX_DURATION_MS)
	if (capped.getTime() > hardCap.getTime()) capped = hardCap
	if (capped.getTime() < startedAt.getTime()) capped = startedAt
	return capped
}

/**
 * When LiveKit webhooks were missed (localhost), infer attendees from appointment + guests
 * and bill each for the (capped) room duration (conservative; matches typical 2-party REN).
 */
export async function reconcileParticipantSessionsFromRoom(
	sessionRoomId: string,
	dbx: DbExecutor = db
): Promise<number> {
	const [room] = await dbx
		.select({
			id: sessionRooms.id,
			appointmentId: sessionRooms.appointmentId,
			startedAt: sessionRooms.startedAt,
			endedAt: sessionRooms.endedAt,
			meetingEndsAt: sessionRooms.meetingEndsAt,
			enpUserId: appointments.enpUserId,
			clientUserId: appointments.clientUserId,
		})
		.from(sessionRooms)
		.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
		.where(eq(sessionRooms.id, sessionRoomId))
		.limit(1)

	if (!room?.endedAt) return 0

	const joinedAt = room.startedAt
	const leftAt = cappedReconcileLeftAt(room.startedAt, room.endedAt, room.meetingEndsAt)
	const durationSeconds = Math.max(0, Math.ceil((leftAt.getTime() - joinedAt.getTime()) / 1000))
	if (durationSeconds <= 0) return 0

	const billableMinutes = billableMinutesFromSeconds(durationSeconds)

	const existing = await dbx
		.select({ participantUserId: livekitParticipantSessions.participantUserId })
		.from(livekitParticipantSessions)
		.where(eq(livekitParticipantSessions.sessionRoomId, sessionRoomId))

	const existingUserIds = new Set(existing.map(r => r.participantUserId))

	const guests = await dbx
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
		await dbx.insert(livekitParticipantSessions).values({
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
export async function listSessionRoomIdsNeedingReconcile(
	sessionRoomIds: string[]
): Promise<string[]> {
	if (sessionRoomIds.length === 0) return []

	const withSessions = await db
		.selectDistinct({ sessionRoomId: livekitParticipantSessions.sessionRoomId })
		.from(livekitParticipantSessions)
		.where(inArray(livekitParticipantSessions.sessionRoomId, sessionRoomIds))

	const covered = new Set(withSessions.map(r => r.sessionRoomId))
	return sessionRoomIds.filter(id => !covered.has(id))
}
