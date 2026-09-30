import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import {
	isQueuedSignerAdmission,
	type SessionSignerQueueSnapshot,
	type SignerAdmissionMode,
} from "@repo/contracts"
import {
	appointments,
	meetingSignatureRequests,
	sessionRooms,
	sessionSignerQueue,
	users,
} from "@repo/db/schema"
import { and, asc, eq, ne, sql } from "drizzle-orm"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"

import { EventsService } from "../events/events.service"
import {
	canReceiveLiveKitToken,
	orderSignersForQueue,
	pickFollowingForNext,
	pickNextWaitingOrNext,
} from "./lib/session-signer-queue"

@Injectable()
export class SessionSignerQueueService {
	private readonly log = new Logger(SessionSignerQueueService.name)

	constructor(
		private readonly events: EventsService,
		private readonly livekit: LiveKitTokenService
	) {}

	async getSnapshot(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<SessionSignerQueueSnapshot> {
		const apt = await this.requireAppointmentParty(ctx, appointmentId)
		if (isQueuedSignerAdmission(apt.signerAdmissionMode)) {
			await this.ensureQueueSeeded(appointmentId, apt.enpUserId)
		}
		return this.buildSnapshot(appointmentId, apt.signerAdmissionMode)
	}

	async joinWaiting(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<SessionSignerQueueSnapshot> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const apt = await this.requireAppointmentParty(ctx, appointmentId)
		if (!isQueuedSignerAdmission(apt.signerAdmissionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This appointment is not using queued signer admission",
			})
		}
		if (ctx.userId === apt.enpUserId) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP does not join the signer waiting queue" })
		}

		await this.ensureQueueSeeded(appointmentId, apt.enpUserId)
		const now = new Date()
		const [row] = await db
			.select()
			.from(sessionSignerQueue)
			.where(
				and(
					eq(sessionSignerQueue.appointmentId, appointmentId),
					eq(sessionSignerQueue.signerUserId, ctx.userId)
				)
			)
			.limit(1)

		if (!row) {
			throw new ORPCError("FORBIDDEN", {
				message: "You are not in the signer queue for this session",
			})
		}

		if (row.status === "waiting" || row.status === "next") {
			await db
				.update(sessionSignerQueue)
				.set({
					joinedWaitingAt: row.joinedWaitingAt ?? now,
					updatedAt: now,
					version: row.version + 1,
				})
				.where(eq(sessionSignerQueue.id, row.id))
		}

		const snapshot = await this.buildSnapshot(appointmentId, apt.signerAdmissionMode)
		this.emitQueueUpdated(apt, snapshot)
		return snapshot
	}

	async callNext(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		_idempotencyKey?: string
	): Promise<SessionSignerQueueSnapshot> {
		void _idempotencyKey
		const apt = await this.requireEnp(ctx, appointmentId)
		if (!isQueuedSignerAdmission(apt.signerAdmissionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This appointment is not using queued signer admission",
			})
		}

		await this.ensureQueueSeeded(appointmentId, apt.enpUserId)

		const snapshot = await db.transaction(async tx => {
			const rows = await tx
				.select()
				.from(sessionSignerQueue)
				.where(eq(sessionSignerQueue.appointmentId, appointmentId))
				.orderBy(asc(sessionSignerQueue.queueNumber))
				.for("update")

			const now = new Date()
			const current = rows.find(
				r => r.status === "in_notarization" || r.status === "connecting"
			)
			if (current) {
				await tx
					.update(sessionSignerQueue)
					.set({
						status: "completed",
						notarizationEndedAt: now,
						updatedAt: now,
						version: current.version + 1,
					})
					.where(eq(sessionSignerQueue.id, current.id))
			}

			const afterComplete = rows.map(r =>
				r.id === current?.id ? { ...r, status: "completed" as const } : r
			)

			const selected = pickNextWaitingOrNext(afterComplete)
			if (selected) {
				await tx
					.update(sessionSignerQueue)
					.set({
						status: "connecting",
						calledAt: now,
						updatedAt: now,
						version: sql`${sessionSignerQueue.version} + 1`,
					})
					.where(eq(sessionSignerQueue.id, selected.id))

				const following = pickFollowingForNext(afterComplete, selected.id)
				if (following) {
					await tx
						.update(sessionSignerQueue)
						.set({
							status: "next",
							updatedAt: now,
							version: sql`${sessionSignerQueue.version} + 1`,
						})
						.where(eq(sessionSignerQueue.id, following.id))
				}
			}

			return this.buildSnapshot(appointmentId, apt.signerAdmissionMode)
		})

		if (apt.livekitRoomName) {
			const completedJustNow = snapshot.entries
				.filter(e => e.status === "completed" && e.notarizationEndedAt)
				.toSorted((a, b) =>
					(b.notarizationEndedAt ?? "").localeCompare(a.notarizationEndedAt ?? "")
				)[0]
			if (completedJustNow) {
				void this.livekit
					.removeParticipant(apt.livekitRoomName, completedJustNow.signerUserId)
					.catch(err =>
						this.log.warn(
							`RemoveParticipant failed for ${completedJustNow.signerUserId}: ${
								err instanceof Error ? err.message : String(err)
							}`
						)
					)
			}
		}

		this.emitQueueUpdated(apt, snapshot)
		const connecting = snapshot.entries.find(e => e.status === "connecting")
		if (connecting) {
			this.events.emitToUser(connecting.signerUserId, "session:signer-notarization-ready", {
				appointmentId,
				signerUserId: connecting.signerUserId,
			})
		}
		return snapshot
	}

	async markNoShowOrSkip(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		signerUserId: string,
		status: "no_show" | "skipped"
	): Promise<SessionSignerQueueSnapshot> {
		const apt = await this.requireEnp(ctx, appointmentId)
		if (!isQueuedSignerAdmission(apt.signerAdmissionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This appointment is not using queued signer admission",
			})
		}

		await db.transaction(async tx => {
			const rows = await tx
				.select()
				.from(sessionSignerQueue)
				.where(eq(sessionSignerQueue.appointmentId, appointmentId))
				.orderBy(asc(sessionSignerQueue.queueNumber))
				.for("update")

			const target = rows.find(r => r.signerUserId === signerUserId)
			if (!target) {
				throw new ORPCError("NOT_FOUND", { message: "Signer is not in the queue" })
			}
			if (target.status === "completed") {
				throw new ORPCError("BAD_REQUEST", { message: "Signer already completed" })
			}

			const now = new Date()
			await tx
				.update(sessionSignerQueue)
				.set({
					status,
					notarizationEndedAt: now,
					updatedAt: now,
					version: target.version + 1,
				})
				.where(eq(sessionSignerQueue.id, target.id))

			const after = rows.map(r => (r.id === target.id ? { ...r, status } : r))
			const hasActive = after.some(
				r => r.status === "connecting" || r.status === "in_notarization"
			)
			if (!hasActive) {
				const selected = pickNextWaitingOrNext(after)
				if (selected) {
					await tx
						.update(sessionSignerQueue)
						.set({
							status: "connecting",
							calledAt: now,
							updatedAt: now,
							version: sql`${sessionSignerQueue.version} + 1`,
						})
						.where(eq(sessionSignerQueue.id, selected.id))
					const following = pickFollowingForNext(after, selected.id)
					if (following) {
						await tx
							.update(sessionSignerQueue)
							.set({
								status: "next",
								updatedAt: now,
								version: sql`${sessionSignerQueue.version} + 1`,
							})
							.where(eq(sessionSignerQueue.id, following.id))
					}
				}
			} else if (!after.some(r => r.status === "next")) {
				const following = pickFollowingForNext(after, target.id)
				if (following) {
					await tx
						.update(sessionSignerQueue)
						.set({
							status: "next",
							updatedAt: now,
							version: sql`${sessionSignerQueue.version} + 1`,
						})
						.where(eq(sessionSignerQueue.id, following.id))
				}
			}
		})

		if (apt.livekitRoomName) {
			void this.livekit
				.removeParticipant(apt.livekitRoomName, signerUserId)
				.catch(err =>
					this.log.warn(
						`RemoveParticipant failed for ${signerUserId}: ${
							err instanceof Error ? err.message : String(err)
						}`
					)
				)
		}

		const snapshot = await this.buildSnapshot(appointmentId, apt.signerAdmissionMode)
		this.emitQueueUpdated(apt, snapshot)
		const connecting = snapshot.entries.find(e => e.status === "connecting")
		if (connecting) {
			this.events.emitToUser(connecting.signerUserId, "session:signer-notarization-ready", {
				appointmentId,
				signerUserId: connecting.signerUserId,
			})
		}
		return snapshot
	}

	async confirmConnected(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<SessionSignerQueueSnapshot> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const apt = await this.requireAppointmentParty(ctx, appointmentId)
		if (!isQueuedSignerAdmission(apt.signerAdmissionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This appointment is not using queued signer admission",
			})
		}

		const [row] = await db
			.select()
			.from(sessionSignerQueue)
			.where(
				and(
					eq(sessionSignerQueue.appointmentId, appointmentId),
					eq(sessionSignerQueue.signerUserId, ctx.userId)
				)
			)
			.limit(1)

		if (!row) {
			throw new ORPCError("FORBIDDEN", { message: "You are not in the signer queue" })
		}
		if (row.status !== "connecting" && row.status !== "in_notarization") {
			throw new ORPCError("BAD_REQUEST", {
				message: "You are not the currently called signer",
			})
		}

		if (row.status === "connecting") {
			const now = new Date()
			await db
				.update(sessionSignerQueue)
				.set({
					status: "in_notarization",
					notarizationStartedAt: now,
					updatedAt: now,
					version: row.version + 1,
				})
				.where(eq(sessionSignerQueue.id, row.id))
		}

		const snapshot = await this.buildSnapshot(appointmentId, apt.signerAdmissionMode)
		this.emitQueueUpdated(apt, snapshot)
		return snapshot
	}

	/**
	 * Gate LiveKit join tokens for queued 1:1 sessions.
	 * ENP always allowed; non-ENP only when connecting / in_notarization.
	 */
	async assertCanMintLiveKitToken(args: {
		appointmentId: string
		userId: string
		isEnp: boolean
		signerAdmissionMode: SignerAdmissionMode
	}): Promise<void> {
		if (!isQueuedSignerAdmission(args.signerAdmissionMode)) return
		if (args.isEnp) return

		const [row] = await db
			.select({ status: sessionSignerQueue.status })
			.from(sessionSignerQueue)
			.where(
				and(
					eq(sessionSignerQueue.appointmentId, args.appointmentId),
					eq(sessionSignerQueue.signerUserId, args.userId)
				)
			)
			.limit(1)

		const allowed = canReceiveLiveKitToken({
			signerAdmissionMode: args.signerAdmissionMode,
			isEnp: false,
			queueStatus: row?.status ?? null,
		})
		if (!allowed) {
			throw new ORPCError("FORBIDDEN", {
				message:
					"Wait for the notary to call you before joining the private notarization room.",
			})
		}
	}

	private async ensureQueueSeeded(appointmentId: string, enpUserId: string): Promise<void> {
		const existing = await db
			.select({ id: sessionSignerQueue.id })
			.from(sessionSignerQueue)
			.where(eq(sessionSignerQueue.appointmentId, appointmentId))
			.limit(1)
		if (existing.length > 0) {
			await this.syncNewSignersIntoQueue(appointmentId, enpUserId)
			return
		}

		const sigRows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				signingOrder: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.where(eq(meetingSignatureRequests.appointmentId, appointmentId))

		const minOrder = new Map<string, number>()
		const signerIds: string[] = []
		for (const row of sigRows) {
			if (row.signerUserId === enpUserId || row.signerRole === "notary") continue
			signerIds.push(row.signerUserId)
			const prev = minOrder.get(row.signerUserId)
			if (prev === undefined || row.signingOrder < prev) {
				minOrder.set(row.signerUserId, row.signingOrder)
			}
		}

		const ordered = orderSignersForQueue({
			signerUserIds: signerIds,
			minSigningOrderByUserId: minOrder,
		})

		let finalOrdered = ordered
		if (finalOrdered.length === 0) {
			const [apt] = await db
				.select({ clientUserId: appointments.clientUserId })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (apt?.clientUserId && apt.clientUserId !== enpUserId) {
				finalOrdered = [apt.clientUserId]
			}
		}
		if (finalOrdered.length === 0) return

		const now = new Date()
		await db.insert(sessionSignerQueue).values(
			finalOrdered.map((signerUserId, index) => ({
				appointmentId,
				signerUserId,
				queueNumber: index + 1,
				status: index === 0 ? ("next" as const) : ("waiting" as const),
				createdAt: now,
				updatedAt: now,
			}))
		)
	}

	private async syncNewSignersIntoQueue(appointmentId: string, enpUserId: string): Promise<void> {
		const [queueRows, sigRows] = await Promise.all([
			db
				.select({ signerUserId: sessionSignerQueue.signerUserId, queueNumber: sessionSignerQueue.queueNumber })
				.from(sessionSignerQueue)
				.where(eq(sessionSignerQueue.appointmentId, appointmentId)),
			db
				.select({
					signerUserId: meetingSignatureRequests.signerUserId,
					signerRole: meetingSignatureRequests.signerRole,
					signingOrder: meetingSignatureRequests.signingOrder,
				})
				.from(meetingSignatureRequests)
				.where(eq(meetingSignatureRequests.appointmentId, appointmentId)),
		])

		const known = new Set(queueRows.map(r => r.signerUserId))
		const minOrder = new Map<string, number>()
		const newcomers: string[] = []
		for (const row of sigRows) {
			if (row.signerUserId === enpUserId || row.signerRole === "notary") continue
			if (known.has(row.signerUserId)) continue
			newcomers.push(row.signerUserId)
			const prev = minOrder.get(row.signerUserId)
			if (prev === undefined || row.signingOrder < prev) {
				minOrder.set(row.signerUserId, row.signingOrder)
			}
		}
		if (newcomers.length === 0) return

		const maxQueue = queueRows.reduce((m, r) => Math.max(m, r.queueNumber), 0)
		const ordered = orderSignersForQueue({
			signerUserIds: newcomers,
			minSigningOrderByUserId: minOrder,
		})
		const now = new Date()
		await db.insert(sessionSignerQueue).values(
			ordered.map((signerUserId, index) => ({
				appointmentId,
				signerUserId,
				queueNumber: maxQueue + index + 1,
				status: "waiting" as const,
				createdAt: now,
				updatedAt: now,
			}))
		)
	}

	private async buildSnapshot(
		appointmentId: string,
		signerAdmissionMode: SignerAdmissionMode
	): Promise<SessionSignerQueueSnapshot> {
		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)

		const rows = await db
			.select({
				queue: sessionSignerQueue,
				signerName: users.name,
			})
			.from(sessionSignerQueue)
			.innerJoin(users, eq(users.id, sessionSignerQueue.signerUserId))
			.where(eq(sessionSignerQueue.appointmentId, appointmentId))
			.orderBy(asc(sessionSignerQueue.queueNumber))

		const pendingDocs = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.status, "pending"),
					ne(meetingSignatureRequests.signerRole, "notary")
				)
			)

		const docsBySigner = new Map<string, string[]>()
		for (const row of pendingDocs) {
			const list = docsBySigner.get(row.signerUserId) ?? []
			list.push(row.documentFileObjectId)
			docsBySigner.set(row.signerUserId, list)
		}

		const entries = rows.map(({ queue, signerName }) => ({
			id: queue.id,
			appointmentId: queue.appointmentId,
			signerUserId: queue.signerUserId,
			signerName: signerName?.trim() || "Signer",
			queueNumber: queue.queueNumber,
			status: queue.status,
			pendingDocumentFileObjectIds: docsBySigner.get(queue.signerUserId) ?? [],
			joinedWaitingAt: queue.joinedWaitingAt?.toISOString() ?? null,
			calledAt: queue.calledAt?.toISOString() ?? null,
			notarizationStartedAt: queue.notarizationStartedAt?.toISOString() ?? null,
			notarizationEndedAt: queue.notarizationEndedAt?.toISOString() ?? null,
		}))

		return {
			appointmentId,
			sessionRoomId: room?.id ?? null,
			signerAdmissionMode,
			entries,
			currentSignerUserId:
				entries.find(e => e.status === "in_notarization" || e.status === "connecting")
					?.signerUserId ?? null,
			nextSignerUserId: entries.find(e => e.status === "next")?.signerUserId ?? null,
		}
	}

	private emitQueueUpdated(
		apt: { enpUserId: string; clientUserId: string; sessionRoomId: string | null },
		snapshot: SessionSignerQueueSnapshot
	) {
		this.events.emitToUser(apt.enpUserId, "session:signer-queue-updated", snapshot)
		this.events.emitToUser(apt.clientUserId, "session:signer-queue-updated", snapshot)
		for (const entry of snapshot.entries) {
			this.events.emitToUser(entry.signerUserId, "session:signer-queue-updated", snapshot)
		}
		if (apt.sessionRoomId) {
			this.events.emitToSession(apt.sessionRoomId, "session:signer-queue-updated", snapshot)
		}
	}

	private async requireAppointmentParty(ctx: QlegalSessionContext | null, appointmentId: string) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				signerAdmissionMode: appointments.signerAdmissionMode,
				sessionRoomId: sessionRooms.id,
				livekitRoomName: sessionRooms.livekitRoomName,
			})
			.from(appointments)
			.leftJoin(sessionRooms, eq(sessionRooms.appointmentId, appointments.id))
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		if (!row) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })

		const isParty = ctx.userId === row.enpUserId || ctx.userId === row.clientUserId
		let isQueuedSigner = false
		if (!isParty) {
			const [q] = await db
				.select({ id: sessionSignerQueue.id })
				.from(sessionSignerQueue)
				.where(
					and(
						eq(sessionSignerQueue.appointmentId, appointmentId),
						eq(sessionSignerQueue.signerUserId, ctx.userId)
					)
				)
				.limit(1)
			isQueuedSigner = Boolean(q)
		}
		if (!isParty && !isQueuedSigner) {
			throw new ORPCError("FORBIDDEN", { message: "Not a participant of this appointment" })
		}

		return {
			...row,
			signerAdmissionMode: (row.signerAdmissionMode ?? "shared_room") as SignerAdmissionMode,
			sessionRoomId: row.sessionRoomId,
			livekitRoomName: row.livekitRoomName,
		}
	}

	private async requireEnp(ctx: QlegalSessionContext | null, appointmentId: string) {
		const apt = await this.requireAppointmentParty(ctx, appointmentId)
		if (!ctx?.userId || ctx.userId !== apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the ENP can manage the signer queue" })
		}
		return apt
	}
}

/** Resolve ENP firm kind for validating queued_1to1. */
export { resolveEnpSubOrgKind } from "../sub-orgs/lib/resolve-enp-sub-org-kind"
