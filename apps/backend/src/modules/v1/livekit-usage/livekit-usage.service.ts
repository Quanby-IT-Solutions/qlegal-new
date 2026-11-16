import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, sql, sum } from "drizzle-orm"
import type { WebhookEvent } from "livekit-server-sdk"

import {
	appointments,
	livekitParticipantSessions,
	livekitRoomUsage,
	livekitWebhookEvents,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { isRecordingClaim } from "@/modules/v1/sessions/lib/recording-claim"
import { egressEndedAt, egressHasEndedAt } from "@/modules/v1/sessions/lib/recording-egress-minutes"

import {
	billableMinutesFromSeconds,
	totalEgressBillableMinutes,
} from "./lib/livekit-billable-minutes"
import { computeLiveKitRoomCost, liveKitCostRatesFromEnv } from "./lib/livekit-cost"
import { resolveAppointmentRoom, type ResolvedAppointmentRoom } from "./lib/livekit-room-resolve"
import {
	listSessionRoomIdsNeedingReconcile,
	reconcileParticipantSessionsFromRoom,
	type DbExecutor,
} from "./lib/livekit-usage-reconcile"

type ParticipantRole = "enp" | "client" | "guest_signer" | "admin_host" | "unknown"

function webhookEventTime(event: WebhookEvent): Date {
	const raw = event.createdAt
	if (raw !== null && raw !== undefined) {
		const n = typeof raw === "bigint" ? Number(raw) : Number(raw)
		if (Number.isFinite(n) && n > 0) {
			return n > 1e12 ? new Date(n) : new Date(n * 1000)
		}
	}
	return new Date()
}

function participantJoinedTime(event: WebhookEvent): Date {
	const joinedAt = event.participant?.joinedAt
	if (joinedAt !== null && joinedAt !== undefined) {
		const n = typeof joinedAt === "bigint" ? Number(joinedAt) : Number(joinedAt)
		if (Number.isFinite(n) && n > 0) {
			return n > 1e12 ? new Date(n) : new Date(n * 1000)
		}
	}
	return webhookEventTime(event)
}

function parseParticipantRole(metadata?: string): ParticipantRole {
	if (!metadata?.trim()) return "unknown"
	try {
		const parsed = JSON.parse(metadata) as { role?: string }
		switch (parsed.role) {
			case "enp":
			case "client":
			case "guest_signer":
			case "admin_host":
				return parsed.role
			default:
				return "unknown"
		}
	} catch {
		return "unknown"
	}
}

function monthBounds(month: string): { start: Date; end: Date } {
	const [year, mon] = month.split("-").map(Number)
	if (!year || !mon) {
		const now = new Date()
		return {
			start: new Date(now.getFullYear(), now.getMonth(), 1),
			end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
		}
	}
	return {
		start: new Date(year, mon - 1, 1),
		end: new Date(year, mon, 1),
	}
}

function resolveUsageMonth(month?: string): string {
	if (!month || month === "all") return "all"
	return month
}

function finalizedAtFilter(month: string) {
	if (month === "all") {
		return isNotNull(livekitRoomUsage.finalizedAt)
	}
	const { start, end } = monthBounds(month)
	return and(gte(livekitRoomUsage.finalizedAt, start), lt(livekitRoomUsage.finalizedAt, end))
}

type EnpUsageRow = {
	appointmentId: string
	title: string
	scheduledAt: Date | null
	webrtcBillableMinutes: number
	egressBillableMinutes: number
	estimatedCostPhp: number
	finalizedAt: Date | null
	sessionRoomId: string
}

async function selectEnpUsageRows(enpUserId: string, month: string): Promise<EnpUsageRow[]> {
	return db
		.select({
			appointmentId: livekitRoomUsage.appointmentId,
			title: appointments.title,
			scheduledAt: appointments.scheduledAt,
			webrtcBillableMinutes: livekitRoomUsage.webrtcBillableMinutes,
			egressBillableMinutes: livekitRoomUsage.egressBillableMinutes,
			estimatedCostPhp: livekitRoomUsage.estimatedCostPhp,
			finalizedAt: livekitRoomUsage.finalizedAt,
			sessionRoomId: livekitRoomUsage.sessionRoomId,
		})
		.from(livekitRoomUsage)
		.innerJoin(appointments, eq(appointments.id, livekitRoomUsage.appointmentId))
		.where(and(eq(livekitRoomUsage.enpUserId, enpUserId), finalizedAtFilter(month)))
		.orderBy(desc(livekitRoomUsage.finalizedAt))
}

type AdminEnpUsageRow = EnpUsageRow & { enpUserId: string }

async function selectAdminUsageRows(month: string): Promise<AdminEnpUsageRow[]> {
	return db
		.select({
			enpUserId: livekitRoomUsage.enpUserId,
			appointmentId: livekitRoomUsage.appointmentId,
			title: appointments.title,
			scheduledAt: appointments.scheduledAt,
			webrtcBillableMinutes: livekitRoomUsage.webrtcBillableMinutes,
			egressBillableMinutes: livekitRoomUsage.egressBillableMinutes,
			estimatedCostPhp: livekitRoomUsage.estimatedCostPhp,
			finalizedAt: livekitRoomUsage.finalizedAt,
			sessionRoomId: livekitRoomUsage.sessionRoomId,
		})
		.from(livekitRoomUsage)
		.innerJoin(appointments, eq(appointments.id, livekitRoomUsage.appointmentId))
		.where(finalizedAtFilter(month))
		.orderBy(desc(livekitRoomUsage.finalizedAt))
}

async function participantCountsBySessionRoom(
	sessionRoomIds: string[]
): Promise<Map<string, number>> {
	if (sessionRoomIds.length === 0) return new Map()

	const counts = await db
		.select({
			sessionRoomId: livekitParticipantSessions.sessionRoomId,
			count: sql<number>`count(distinct ${livekitParticipantSessions.participantUserId})`,
		})
		.from(livekitParticipantSessions)
		.where(inArray(livekitParticipantSessions.sessionRoomId, sessionRoomIds))
		.groupBy(livekitParticipantSessions.sessionRoomId)

	return new Map(counts.map(row => [row.sessionRoomId, Number(row.count ?? 0)]))
}

function mapUsageRowsToAppointments(rows: EnpUsageRow[], countsByRoom: Map<string, number>) {
	return rows.map(row => ({
		appointmentId: row.appointmentId,
		title: row.title,
		scheduledAt: row.scheduledAt?.toISOString() ?? null,
		webrtcBillableMinutes: row.webrtcBillableMinutes,
		egressBillableMinutes: row.egressBillableMinutes,
		participantCount: countsByRoom.get(row.sessionRoomId) ?? 0,
		totalBillableMinutes: row.webrtcBillableMinutes + row.egressBillableMinutes,
		estimatedCostPhp: row.estimatedCostPhp,
		finalizedAt: row.finalizedAt?.toISOString() ?? null,
	}))
}

/** The only events the webhook acts on. Any other event is recorded for dedupe and nothing more. */
const ROOM_EVENTS_HANDLED = new Set<string>([
	"participant_joined",
	"participant_left",
	"participant_connection_aborted",
	"room_finished",
	"egress_ended",
])

/**
 * The LiveKit room name a handled webhook event is about. `undefined` for an event the webhook
 * does not act on (room_started, track_published, ingress_*, ...), so those never pay for a room
 * lookup, and for a handled event that carries no room name.
 */
export function webhookRoomName(event: WebhookEvent): string | undefined {
	if (!ROOM_EVENTS_HANDLED.has(event.event)) return undefined
	return event.event === "egress_ended"
		? (event.room?.name ?? event.egressInfo?.roomName)
		: event.room?.name
}

@Injectable()
export class LivekitUsageService {
	private readonly log = new Logger(LivekitUsageService.name)

	async handleWebhookEvent(event: WebhookEvent): Promise<void> {
		const eventId = event.id?.trim()
		if (!eventId) {
			this.log.warn("LiveKit webhook missing event id — skipping")
			return
		}

		// Resolve the room BEFORE opening the transaction: the lookup runs on the global pool, and
		// doing it inside the transaction would hold one connection while waiting on a second.
		const roomName = webhookRoomName(event)
		const resolved = roomName ? await resolveAppointmentRoom(roomName) : null

		// The dedupe row and the handler's writes commit together or not at all: a handler failure
		// rolls the dedupe row back (so LiveKit's retry is processed), and a crash between the two
		// can never leave a recorded event whose effects were lost.
		await db.transaction(async tx => {
			const inserted = await tx
				.insert(livekitWebhookEvents)
				.values({ eventId, eventType: event.event })
				.onConflictDoNothing()
				.returning({ eventId: livekitWebhookEvents.eventId })

			if (inserted.length === 0) {
				this.log.debug(
					`LiveKit webhook ${eventId} (${event.event}) already handled — ignoring duplicate`
				)
				return
			}

			switch (event.event) {
				case "participant_joined":
					await this.onParticipantJoined(event, resolved, tx)
					break
				case "participant_left":
				case "participant_connection_aborted":
					await this.onParticipantLeft(event, resolved, tx)
					break
				case "room_finished":
					await this.onRoomFinished(event, resolved, tx)
					break
				case "egress_ended":
					await this.onEgressEnded(event, resolved, tx)
					break
				default:
					break
			}
		})
	}

	async finalizeRoomUsage(
		sessionRoomId: string,
		finalizedAt = new Date(),
		opts: {
			/** When the still-open recording segment really ended (egress end), if known. */
			openSegmentEndedAt?: Date | null
		} = {},
		dbx: DbExecutor = db
	): Promise<void> {
		const [room] = await dbx
			.select({
				id: sessionRooms.id,
				appointmentId: sessionRooms.appointmentId,
				enpUserId: appointments.enpUserId,
				recordingEgressId: sessionRooms.recordingEgressId,
				recordingStartedAt: sessionRooms.recordingStartedAt,
				recordingStoppedAt: sessionRooms.recordingStoppedAt,
				recordingPriorEgressMinutes: sessionRooms.recordingPriorEgressMinutes,
				endedAt: sessionRooms.endedAt,
			})
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)

		if (!room) return

		const closeAt = room.endedAt ?? finalizedAt

		const openSpans = await dbx
			.select()
			.from(livekitParticipantSessions)
			.where(
				and(
					eq(livekitParticipantSessions.sessionRoomId, sessionRoomId),
					eq(livekitParticipantSessions.open, true)
				)
			)

		for (const span of openSpans) {
			const durationSeconds = Math.max(
				0,
				Math.ceil((closeAt.getTime() - span.joinedAt.getTime()) / 1000)
			)
			await dbx
				.update(livekitParticipantSessions)
				.set({
					leftAt: closeAt,
					durationSeconds,
					billableMinutes: billableMinutesFromSeconds(durationSeconds),
					open: false,
					updatedAt: new Date(),
				})
				.where(eq(livekitParticipantSessions.id, span.id))
		}

		await reconcileParticipantSessionsFromRoom(sessionRoomId, dbx)

		const [webrtcRow] = await dbx
			.select({
				total: sum(livekitParticipantSessions.billableMinutes),
			})
			.from(livekitParticipantSessions)
			.where(eq(livekitParticipantSessions.sessionRoomId, sessionRoomId))

		const webrtcBillableMinutes = Number(webrtcRow?.total ?? 0)

		// Every segment of the appointment's room, across reschedule runs: earlier segments are
		// carried in recordingPriorEgressMinutes, the current one comes from its start and stop.
		// A segment that is still open (its finalize failed or has not run) is billed up to its
		// real end: the egress end time when known, else when the room closed. It is never 0.
		// A claim placeholder has no egress behind it, so it adds nothing.
		const hasRealOpenSegment = Boolean(
			room.recordingStartedAt &&
			!room.recordingStoppedAt &&
			room.recordingEgressId &&
			!isRecordingClaim(room.recordingEgressId)
		)
		const egressBillableMinutes = totalEgressBillableMinutes({
			priorMinutes: room.recordingPriorEgressMinutes,
			startedAt: room.recordingStartedAt,
			stoppedAt:
				room.recordingStoppedAt ??
				(hasRealOpenSegment ? (opts.openSegmentEndedAt ?? closeAt) : null),
		})

		const rates = liveKitCostRatesFromEnv()
		const [existing] = await dbx
			.select({ estimatedBandwidthGb: livekitRoomUsage.estimatedBandwidthGb })
			.from(livekitRoomUsage)
			.where(eq(livekitRoomUsage.sessionRoomId, sessionRoomId))
			.limit(1)

		const cost = computeLiveKitRoomCost({
			webrtcBillableMinutes,
			egressBillableMinutes,
			estimatedBandwidthGb: existing?.estimatedBandwidthGb,
			rates,
		})

		const now = new Date()
		await dbx
			.insert(livekitRoomUsage)
			.values({
				sessionRoomId,
				appointmentId: room.appointmentId,
				enpUserId: room.enpUserId,
				webrtcBillableMinutes,
				egressBillableMinutes,
				estimatedBandwidthGb: cost.estimatedBandwidthGb,
				estimatedCostUsd: 0,
				estimatedCostPhp: cost.estimatedCostPhp,
				costRatesSnapshot: JSON.stringify(cost.rates),
				finalizedAt: closeAt,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: livekitRoomUsage.sessionRoomId,
				set: {
					webrtcBillableMinutes,
					egressBillableMinutes,
					estimatedBandwidthGb: cost.estimatedBandwidthGb,
					estimatedCostUsd: 0,
					estimatedCostPhp: cost.estimatedCostPhp,
					costRatesSnapshot: JSON.stringify(cost.rates),
					finalizedAt: closeAt,
					updatedAt: now,
				},
			})
	}

	async listForEnp(ctx: QlegalSessionContext, input: { month?: string }) {
		if (ctx.role !== "enp") {
			throw new ORPCError("FORBIDDEN", { message: "ENP access required" })
		}

		const enpUserId = ctx.userId
		const month = resolveUsageMonth(input.month)

		await this.ensureEndedRoomsFinalizedForEnp(enpUserId)

		let rows = await selectEnpUsageRows(enpUserId, month)

		const needsReconcile = await listSessionRoomIdsNeedingReconcile(
			rows.map(row => row.sessionRoomId)
		)
		for (const sessionRoomId of needsReconcile) {
			try {
				await this.finalizeRoomUsage(sessionRoomId)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`LiveKit usage reconcile failed for room ${sessionRoomId}: ${msg}`)
			}
		}

		if (needsReconcile.length > 0) {
			rows = await selectEnpUsageRows(enpUserId, month)
		}

		const countsByRoom = await participantCountsBySessionRoom(rows.map(row => row.sessionRoomId))
		const appointmentsList = mapUsageRowsToAppointments(rows, countsByRoom)

		const summary = appointmentsList.reduce(
			(acc, row) => ({
				webrtcBillableMinutes: acc.webrtcBillableMinutes + row.webrtcBillableMinutes,
				egressBillableMinutes: acc.egressBillableMinutes + row.egressBillableMinutes,
				estimatedCostPhp: acc.estimatedCostPhp + row.estimatedCostPhp,
				appointmentCount: acc.appointmentCount + 1,
			}),
			{
				webrtcBillableMinutes: 0,
				egressBillableMinutes: 0,
				estimatedCostPhp: 0,
				appointmentCount: 0,
			}
		)

		return { month, summary, appointments: appointmentsList }
	}

	async getAppointmentDetail(
		ctx: QlegalSessionContext,
		input: { appointmentId: string },
		isAdmin: boolean
	) {
		const [apt] = await db
			.select({
				id: appointments.id,
				title: appointments.title,
				enpUserId: appointments.enpUserId,
				scheduledAt: appointments.scheduledAt,
			})
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)

		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })

		if (!isAdmin && (ctx.role !== "enp" || ctx.userId !== apt.enpUserId)) {
			throw new ORPCError("FORBIDDEN", { message: "Not allowed to view this usage" })
		}

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, input.appointmentId))
			.limit(1)

		if (room) {
			const needsReconcile = await listSessionRoomIdsNeedingReconcile([room.id])
			if (needsReconcile.length > 0) {
				await this.finalizeRoomUsage(room.id)
			}
		}

		const [usage] = room
			? await db
					.select()
					.from(livekitRoomUsage)
					.where(eq(livekitRoomUsage.sessionRoomId, room.id))
					.limit(1)
			: []

		const participants = room
			? await db
					.select({
						participantUserId: livekitParticipantSessions.participantUserId,
						participantRole: livekitParticipantSessions.participantRole,
						joinedAt: livekitParticipantSessions.joinedAt,
						leftAt: livekitParticipantSessions.leftAt,
						billableMinutes: livekitParticipantSessions.billableMinutes,
						displayName: users.name,
					})
					.from(livekitParticipantSessions)
					.innerJoin(users, eq(users.id, livekitParticipantSessions.participantUserId))
					.where(eq(livekitParticipantSessions.sessionRoomId, room.id))
					.orderBy(livekitParticipantSessions.joinedAt)
			: []

		return {
			appointmentId: apt.id,
			title: apt.title,
			scheduledAt: apt.scheduledAt?.toISOString() ?? null,
			roomUsage: usage
				? {
						webrtcBillableMinutes: usage.webrtcBillableMinutes,
						egressBillableMinutes: usage.egressBillableMinutes,
						estimatedBandwidthGb: usage.estimatedBandwidthGb,
						estimatedCostPhp: usage.estimatedCostPhp,
						finalizedAt: usage.finalizedAt?.toISOString() ?? null,
					}
				: null,
			participants: participants.map(p => ({
				participantUserId: p.participantUserId,
				displayName: p.displayName,
				participantRole: p.participantRole,
				joinedAt: p.joinedAt.toISOString(),
				leftAt: p.leftAt?.toISOString() ?? null,
				billableMinutes: p.billableMinutes ?? 0,
			})),
		}
	}

	async listForAdmin(input: { month?: string }) {
		const month = resolveUsageMonth(input.month)

		const [aggregateRows, detailRows] = await Promise.all([
			db
				.select({
					enpUserId: livekitRoomUsage.enpUserId,
					enpName: users.name,
					enpEmail: users.email,
					webrtcBillableMinutes: sum(livekitRoomUsage.webrtcBillableMinutes),
					egressBillableMinutes: sum(livekitRoomUsage.egressBillableMinutes),
					estimatedCostPhp: sum(livekitRoomUsage.estimatedCostPhp),
					appointmentCount: sql<number>`count(*)::int`,
				})
				.from(livekitRoomUsage)
				.innerJoin(users, eq(users.id, livekitRoomUsage.enpUserId))
				.where(finalizedAtFilter(month))
				.groupBy(livekitRoomUsage.enpUserId, users.name, users.email)
				.orderBy(desc(sum(livekitRoomUsage.estimatedCostPhp))),
			selectAdminUsageRows(month),
		])

		const countsByRoom = await participantCountsBySessionRoom(
			detailRows.map(row => row.sessionRoomId)
		)

		const appointmentsByEnp = new Map<string, EnpUsageRow[]>()
		for (const { enpUserId, ...usageRow } of detailRows) {
			const existing = appointmentsByEnp.get(enpUserId) ?? []
			existing.push(usageRow)
			appointmentsByEnp.set(enpUserId, existing)
		}

		return {
			month,
			enpRows: aggregateRows.map(row => ({
				enpUserId: row.enpUserId,
				enpName: row.enpName,
				enpEmail: row.enpEmail,
				webrtcBillableMinutes: Number(row.webrtcBillableMinutes ?? 0),
				egressBillableMinutes: Number(row.egressBillableMinutes ?? 0),
				estimatedCostPhp: Number(row.estimatedCostPhp ?? 0),
				appointmentCount: Number(row.appointmentCount ?? 0),
				appointments: mapUsageRowsToAppointments(
					appointmentsByEnp.get(row.enpUserId) ?? [],
					countsByRoom
				),
			})),
		}
	}

	private async ensureEndedRoomsFinalizedForEnp(enpUserId: string): Promise<void> {
		const endedWithoutUsage = await db
			.select({ sessionRoomId: sessionRooms.id })
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.leftJoin(livekitRoomUsage, eq(livekitRoomUsage.sessionRoomId, sessionRooms.id))
			.where(
				and(
					eq(appointments.enpUserId, enpUserId),
					isNotNull(sessionRooms.endedAt),
					isNull(livekitRoomUsage.sessionRoomId)
				)
			)

		for (const row of endedWithoutUsage) {
			try {
				await this.finalizeRoomUsage(row.sessionRoomId)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`LiveKit usage backfill failed for room ${row.sessionRoomId}: ${msg}`)
			}
		}
	}

	private async onParticipantJoined(
		event: WebhookEvent,
		resolved: ResolvedAppointmentRoom | null,
		dbx: DbExecutor
	): Promise<void> {
		const participant = event.participant
		if (!resolved || !participant?.sid || !participant.identity) return

		const joinedAt = participantJoinedTime(event)
		const now = new Date()

		await dbx.insert(livekitParticipantSessions).values({
			joinEventId: event.id,
			sessionRoomId: resolved.sessionRoomId,
			appointmentId: resolved.appointmentId,
			enpUserId: resolved.enpUserId,
			participantUserId: participant.identity,
			participantRole: parseParticipantRole(participant.metadata),
			livekitParticipantSid: participant.sid,
			joinedAt,
			open: true,
			createdAt: now,
			updatedAt: now,
		})
	}

	private async onParticipantLeft(
		event: WebhookEvent,
		resolved: ResolvedAppointmentRoom | null,
		dbx: DbExecutor
	): Promise<void> {
		const participant = event.participant
		if (!resolved || !participant?.sid) return

		const leftAt = webhookEventTime(event)
		const [openSpan] = await dbx
			.select()
			.from(livekitParticipantSessions)
			.where(
				and(
					eq(livekitParticipantSessions.sessionRoomId, resolved.sessionRoomId),
					eq(livekitParticipantSessions.livekitParticipantSid, participant.sid),
					eq(livekitParticipantSessions.open, true)
				)
			)
			.limit(1)

		if (!openSpan) return

		const durationSeconds = Math.max(
			0,
			Math.ceil((leftAt.getTime() - openSpan.joinedAt.getTime()) / 1000)
		)

		await dbx
			.update(livekitParticipantSessions)
			.set({
				leftAt,
				durationSeconds,
				billableMinutes: billableMinutesFromSeconds(durationSeconds),
				open: false,
				updatedAt: new Date(),
			})
			.where(eq(livekitParticipantSessions.id, openSpan.id))
	}

	private async onRoomFinished(
		event: WebhookEvent,
		resolved: ResolvedAppointmentRoom | null,
		dbx: DbExecutor
	): Promise<void> {
		if (!resolved) return

		await this.finalizeRoomUsage(resolved.sessionRoomId, webhookEventTime(event), {}, dbx)
	}

	private async onEgressEnded(
		event: WebhookEvent,
		resolved: ResolvedAppointmentRoom | null,
		dbx: DbExecutor
	): Promise<void> {
		if (!resolved) return

		const eventEgressId = event.egressInfo?.egressId
		const [room] = await dbx
			.select({
				recordingEgressId: sessionRooms.recordingEgressId,
				recordingStartedAt: sessionRooms.recordingStartedAt,
				recordingStoppedAt: sessionRooms.recordingStoppedAt,
				recordingPriorEgressMinutes: sessionRooms.recordingPriorEgressMinutes,
			})
			.from(sessionRooms)
			.where(eq(sessionRooms.id, resolved.sessionRoomId))
			.limit(1)

		if (!room) return
		// A room has several egress segments over time. Only the event of the CURRENT egress may
		// touch the current segment; an older one (already banked, or a retry) is ignored so it
		// cannot stamp its end time onto a newer segment. An event with no egress id cannot be
		// attributed to any segment, so it is ignored too (never applied to the current one).
		if (!eventEgressId) {
			this.log.warn(
				`Ignoring egress_ended with no egressId on room ${resolved.sessionRoomId}: cannot attribute it to a segment`
			)
			return
		}
		if (room.recordingEgressId !== eventEgressId) {
			this.log.log(
				`Ignoring egress_ended for ${eventEgressId} on room ${resolved.sessionRoomId}: current egress is ${room.recordingEgressId ?? "none"}`
			)
			return
		}
		// The current egress always has a start; without one there is nothing to bill.
		if (!room.recordingStartedAt) return

		const stoppedAt =
			room.recordingStoppedAt ??
			(egressHasEndedAt(event.egressInfo)
				? egressEndedAt(event.egressInfo, room.recordingStartedAt, webhookEventTime(event))
				: webhookEventTime(event))
		const egressBillableMinutes = totalEgressBillableMinutes({
			priorMinutes: room.recordingPriorEgressMinutes,
			startedAt: room.recordingStartedAt,
			stoppedAt,
		})

		const now = new Date()
		await dbx
			.insert(livekitRoomUsage)
			.values({
				sessionRoomId: resolved.sessionRoomId,
				appointmentId: resolved.appointmentId,
				enpUserId: resolved.enpUserId,
				egressBillableMinutes,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: livekitRoomUsage.sessionRoomId,
				set: {
					egressBillableMinutes,
					updatedAt: now,
				},
			})
	}
}
