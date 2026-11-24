import { and, eq, inArray } from "drizzle-orm"

import {
	resolveClientAppearanceModeForSession,
	type DocumentReviewRequestFile,
	type HybridParticipant,
	type ParticipantsTimelineEntry,
} from "@repo/contracts"
import {
	auditEvents,
	livekitParticipantSessions,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	sessionPresenceAnchors,
	sessionRoomGuestInvites,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	buildParticipantsTimeline,
	normalizeTimelineEmail,
	type TimelineAppearance,
	type TimelineLocationEvent,
	type TimelineReviewInput,
	type TimelineSessionMode,
	type TimelineSourceData,
} from "./participants-timeline"

const SESSION_LOCATION_AUDIT_EVENT = "session_location_verify"

type ReviewRow = {
	id: string
	appointmentPurpose: string | null
	sessionMode: TimelineSessionMode
	clientAppearanceMode: TimelineAppearance | null
	hybridParticipants: HybridParticipant[] | null
	clientUserId: string
	enpUserId: string | null
	approvedAppointmentId: string | null
}

export async function loadParticipantsTimelineByReviewId(args: {
	rows: ReviewRow[]
	notarizationCompleteById: Map<string, boolean>
	filesByRequest: Map<string, DocumentReviewRequestFile[]>
	childIdsByParent: Map<string, string[]>
	names: Map<string, string>
	clientEmails: Map<string, string>
}): Promise<Map<string, ParticipantsTimelineEntry[]>> {
	const result = new Map<string, ParticipantsTimelineEntry[]>()
	const completed: ReviewRow[] = []
	for (const row of args.rows) {
		if ((row.appointmentPurpose ?? "notarization") === "consultation") continue
		if (args.notarizationCompleteById.get(row.id) !== true) continue
		completed.push(row)
	}
	if (completed.length === 0) return result

	const reviewAppointmentIds = new Map<string, Set<string>>()
	const allAppointmentIds = new Set<string>()
	const projectIds = new Set<string>()
	for (const row of completed) {
		const ids = reviewAppointmentIds.get(row.id) ?? new Set<string>()
		if (row.approvedAppointmentId?.trim()) ids.add(row.approvedAppointmentId.trim())
		for (const childId of args.childIdsByParent.get(row.approvedAppointmentId ?? "") ?? []) {
			ids.add(childId)
		}
		for (const file of args.filesByRequest.get(row.id) ?? []) {
			const projectId = file.quicksignProjectId?.trim()
			if (projectId) projectIds.add(projectId)
		}
		reviewAppointmentIds.set(row.id, ids)
	}

	if (projectIds.size > 0) {
		const projectRows = await db
			.select({
				id: quicksignProjects.id,
				appointmentId: quicksignProjects.appointmentId,
			})
			.from(quicksignProjects)
			.where(inArray(quicksignProjects.id, [...projectIds]))
		const projectAppointment = new Map(
			projectRows.map(project => [project.id, project.appointmentId?.trim() || null])
		)
		for (const row of completed) {
			const ids = reviewAppointmentIds.get(row.id) ?? new Set<string>()
			for (const file of args.filesByRequest.get(row.id) ?? []) {
				const projectId = file.quicksignProjectId?.trim()
				if (!projectId) continue
				const appointmentId = projectAppointment.get(projectId)
				if (appointmentId) ids.add(appointmentId)
			}
			reviewAppointmentIds.set(row.id, ids)
		}
	}

	for (const ids of reviewAppointmentIds.values()) {
		for (const id of ids) allAppointmentIds.add(id)
	}

	if (allAppointmentIds.size === 0) {
		for (const row of completed) {
			result.set(row.id, buildParticipantsTimeline(toReviewInput(row, args, []), emptySources()))
		}
		return result
	}

	const appointmentIdList = [...allAppointmentIds]

	const [joinRows, auditRows, anchorRows, meetingRows, roomInviteRows] = await Promise.all([
		db
			.select({
				appointmentId: livekitParticipantSessions.appointmentId,
				userId: livekitParticipantSessions.participantUserId,
				joinedAt: livekitParticipantSessions.joinedAt,
			})
			.from(livekitParticipantSessions)
			.where(inArray(livekitParticipantSessions.appointmentId, appointmentIdList)),
		db
			.select({
				actorUserId: auditEvents.actorUserId,
				targetId: auditEvents.targetId,
				payload: auditEvents.payload,
				occurredAt: auditEvents.occurredAt,
			})
			.from(auditEvents)
			.where(
				and(
					eq(auditEvents.eventType, SESSION_LOCATION_AUDIT_EVENT),
					inArray(auditEvents.targetId, appointmentIdList)
				)
			),
		db
			.select({
				appointmentId: sessionPresenceAnchors.appointmentId,
				enpUserId: sessionPresenceAnchors.enpUserId,
				capturedAt: sessionPresenceAnchors.capturedAt,
			})
			.from(sessionPresenceAnchors)
			.where(inArray(sessionPresenceAnchors.appointmentId, appointmentIdList)),
		db
			.select({
				appointmentId: meetingSignatureRequests.appointmentId,
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
				signedAt: meetingSignatureRequests.signedAt,
				appearanceMode: meetingSignatureRequests.appearanceMode,
			})
			.from(meetingSignatureRequests)
			.where(inArray(meetingSignatureRequests.appointmentId, appointmentIdList)),
		db
			.select({
				appointmentId: sessionRooms.appointmentId,
				email: sessionRoomGuestInvites.inviteeEmail,
				userId: sessionRoomGuestInvites.inviteeUserId,
				intendedRole: sessionRoomGuestInvites.intendedRole,
				appearanceMode: sessionRoomGuestInvites.appearanceMode,
			})
			.from(sessionRoomGuestInvites)
			.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
			.where(inArray(sessionRooms.appointmentId, appointmentIdList)),
	])

	let quicksignSignRows: { projectId: string; email: string; signedAt: Date | null }[] = []
	if (projectIds.size > 0) {
		quicksignSignRows = await db
			.select({
				projectId: quicksignSigners.projectId,
				email: quicksignSigners.email,
				signedAt: quicksignSigners.signedAt,
			})
			.from(quicksignSigners)
			.where(inArray(quicksignSigners.projectId, [...projectIds]))
	}

	const userIds = new Set<string>()
	for (const row of completed) {
		userIds.add(row.clientUserId)
		if (row.enpUserId) userIds.add(row.enpUserId)
	}
	for (const row of joinRows) userIds.add(row.userId)
	for (const row of auditRows) if (row.actorUserId) userIds.add(row.actorUserId)
	for (const row of meetingRows) userIds.add(row.signerUserId)
	for (const row of roomInviteRows) if (row.userId) userIds.add(row.userId)
	for (const row of anchorRows) userIds.add(row.enpUserId)

	const userRows =
		userIds.size > 0
			? await db
					.select({
						id: users.id,
						email: users.email,
						name: users.name,
					})
					.from(users)
					.where(inArray(users.id, [...userIds]))
			: []

	const locationVerifies: TimelineLocationEvent[] = []
	for (const row of auditRows) {
		const payload = (row.payload ?? {}) as {
			appointmentId?: string | null
			allowed?: boolean
			stage?: string | null
		}
		const appointmentId = row.targetId ?? payload.appointmentId ?? null
		if (!appointmentId || !row.actorUserId) continue
		locationVerifies.push({
			appointmentId,
			userId: row.actorUserId,
			occurredAt: row.occurredAt,
			allowed: payload.allowed === true,
			stage: payload.stage ?? null,
		})
	}

	const sources: TimelineSourceData = {
		joins: joinRows,
		locationVerifies,
		presenceAnchors: anchorRows,
		meetingSigns: meetingRows.map(row => ({
			...row,
			appearanceMode:
				row.appearanceMode === "in_person" || row.appearanceMode === "remote"
					? row.appearanceMode
					: null,
		})),
		quicksignSigns: quicksignSignRows,
		users: userRows.map(user => ({
			id: user.id,
			email: user.email,
			name: args.names.get(user.id) || user.name,
		})),
		invites: roomInviteRows.map(row => ({
			appointmentId: row.appointmentId,
			email: row.email,
			userId: row.userId,
			intendedRole:
				row.intendedRole === "witness" || row.intendedRole === "principal"
					? row.intendedRole
					: null,
			appearanceMode:
				row.appearanceMode === "in_person" || row.appearanceMode === "remote"
					? row.appearanceMode
					: null,
		})),
	}

	for (const row of completed) {
		const appointmentIds = [...(reviewAppointmentIds.get(row.id) ?? [])]
		result.set(row.id, buildParticipantsTimeline(toReviewInput(row, args, appointmentIds), sources))
	}

	return result
}

function emptySources(): TimelineSourceData {
	return {
		joins: [],
		locationVerifies: [],
		presenceAnchors: [],
		meetingSigns: [],
		quicksignSigns: [],
		users: [],
		invites: [],
	}
}

function toReviewInput(
	row: ReviewRow,
	args: {
		filesByRequest: Map<string, DocumentReviewRequestFile[]>
		names: Map<string, string>
		clientEmails: Map<string, string>
	},
	appointmentIds: string[]
): TimelineReviewInput {
	const files = (args.filesByRequest.get(row.id) ?? []).map(file => ({
		fileObjectId: file.fileObjectId,
		displayName: file.displayName ?? null,
		notarizationMode: file.clientSigningDetails?.notarizationMode ?? null,
		quicksignProjectId: file.quicksignProjectId ?? null,
		clientSigningDetails: file.clientSigningDetails ?? null,
	}))
	return {
		id: row.id,
		appointmentPurpose: row.appointmentPurpose,
		sessionMode: row.sessionMode,
		clientAppearanceMode: resolveClientAppearanceModeForSession({
			sessionMode: row.sessionMode,
			preferred: row.clientAppearanceMode,
		}),
		hybridParticipants: (row.hybridParticipants ?? []).map(participant => ({
			email: normalizeTimelineEmail(participant.email) ?? participant.email,
			role: participant.role,
			appearanceMode: participant.appearanceMode,
		})),
		clientId: row.clientUserId,
		clientName: args.names.get(row.clientUserId) ?? "Client",
		clientEmail: args.clientEmails.get(row.clientUserId) ?? null,
		enpId: row.enpUserId,
		enpName: row.enpUserId ? (args.names.get(row.enpUserId) ?? "ENP") : null,
		appointmentIds,
		files,
	}
}
