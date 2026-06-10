import { createHash, randomBytes, randomUUID } from "node:crypto"

import { Injectable } from "@nestjs/common"
import { and, desc, eq, or } from "drizzle-orm"
import { ORPCError } from "@orpc/server"
import {
	commissionHearingMessages,
	commissionHearingRoomParticipants,
	commissionHearingRooms,
	enpCommissionApplications,
	fileObjects,
	users,
} from "@repo/db/schema"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { db } from "@/common/database/database.client"
import type { V1Outputs } from "@/config/contract-types"
import { EventsService } from "@/modules/v1/events/events.service"
import { LiveKitEgressService } from "@/services/livekit/livekit-egress.service"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"

import { assertEnaRole } from "./lib/assert-ena"

type CommissionHearingDto = V1Outputs["commissionHearing"]["get"]
type ChatMessageDto = V1Outputs["commissionHearing"]["listChat"][number]
type JoinTokenDto = V1Outputs["commissionHearing"]["issueJoinToken"]
type LobbyCheckResultDto = V1Outputs["commissionHearing"]["lobbyCheck"]
interface InviteApplicantInput {
	id: string
	sendEmail: boolean
	recipientEmail?: string
}

interface LobbyCheckInput {
	id: string
	inviteToken?: string
}

interface RecordingStartedInput {
	id: string
	egressId?: string
	startedAt?: string
}

interface RecordingStoppedInput {
	id: string
	egressId?: string
	fileObjectId?: string
	stoppedAt?: string
}

type HearingRow = typeof commissionHearingRooms.$inferSelect

@Injectable()
export class CommissionHearingsService {
	constructor(
		private readonly livekit: LiveKitTokenService,
		private readonly egress: LiveKitEgressService,
		private readonly events: EventsService
	) {}

	async getOne(ctx: QlegalSessionContext, id: string): Promise<CommissionHearingDto> {
		const row = await this.getVisibleRoom(ctx, id)
		return this.shapeOne(row)
	}

	async listMine(ctx: QlegalSessionContext): Promise<CommissionHearingDto[]> {
		if (!ctx.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const rows = await db
			.select()
			.from(commissionHearingRooms)
			.where(eq(commissionHearingRooms.applicantUserId, ctx.userId))
			.orderBy(desc(commissionHearingRooms.scheduledAt), desc(commissionHearingRooms.createdAt))
		return this.shapeMany(rows)
	}

	async listForEna(ctx: QlegalSessionContext): Promise<CommissionHearingDto[]> {
		assertEnaRole(ctx)
		const rows = await db
			.select()
			.from(commissionHearingRooms)
			.where(eq(commissionHearingRooms.enaUserId, ctx.userId))
			.orderBy(desc(commissionHearingRooms.scheduledAt), desc(commissionHearingRooms.createdAt))
		return this.shapeMany(rows)
	}

	async openSession(ctx: QlegalSessionContext, id: string): Promise<CommissionHearingDto> {
		assertEnaRole(ctx)
		const row = await this.getRoomForEna(ctx, id)
		if (row.status === "ended" || row.status === "cancelled") {
			throw new ORPCError("BAD_REQUEST", { message: "Hearing is already closed" })
		}

		const now = new Date()
		let egressId = row.recordingEgressId
		let recordingStartedAt = row.recordingStartedAt
		if (!egressId) {
			const started = await this.egress.startRoomRecording(row.livekitRoomName)
			egressId = started.egressId
			recordingStartedAt = now
		}

		const [updated] = await db
			.update(commissionHearingRooms)
			.set({
				status: "in_session",
				startedAt: row.startedAt ?? now,
				recordingEgressId: egressId,
				recordingStartedAt,
				updatedAt: now,
			})
			.where(eq(commissionHearingRooms.id, id))
			.returning()

		this.events.emitToSession(id, "commission-hearing:opened", { hearingRoomId: id })
		this.events.emitToSession(id, "commission-hearing:recording", {
			hearingRoomId: id,
			status: "started",
			startedAt: recordingStartedAt?.toISOString() ?? now.toISOString(),
		})
		return this.shapeOne(updated!)
	}

	async endSession(ctx: QlegalSessionContext, id: string): Promise<CommissionHearingDto> {
		assertEnaRole(ctx)
		const row = await this.getRoomForEna(ctx, id)
		const now = new Date()
		let recordingFileObjectId = row.recordingFileObjectId
		let recordingStoppedAt = row.recordingStoppedAt

		if (row.recordingEgressId && !recordingFileObjectId) {
			const stopped = await this.egress.stopRoomRecording(row.recordingEgressId)
			const fileInfo = stopped.info.fileResults[0]
			const s3Key = stopped.s3Key ?? fileInfo?.filename ?? ""
			if (s3Key) {
				const [application] = await db
					.select({ subOrgId: enpCommissionApplications.subOrgId })
					.from(enpCommissionApplications)
					.where(eq(enpCommissionApplications.id, row.applicationId))
					.limit(1)
				const [file] = await db
					.insert(fileObjects)
					.values({
						subOrgId: application?.subOrgId ?? row.applicationId,
						ownerUserId: row.enaUserId,
						bucket: "qlegal-sessions",
						s3Key,
						mime: "video/mp4",
						sizeBytes: Number(fileInfo?.size ?? 0n),
						sha256: createHash("sha256").update(`${row.recordingEgressId}:${s3Key}`).digest("hex"),
						purpose: "session_recording",
						virusScanStatus: "skipped",
					})
					.returning({ id: fileObjects.id })
				recordingFileObjectId = file?.id ?? null
			}
			recordingStoppedAt = now
		}

		const [updated] = await db
			.update(commissionHearingRooms)
			.set({
				status: "ended",
				endedAt: now,
				recordingFileObjectId,
				recordingStoppedAt,
				updatedAt: now,
			})
			.where(eq(commissionHearingRooms.id, id))
			.returning()

		this.events.emitToSession(id, "commission-hearing:ended", { hearingRoomId: id })
		this.events.emitToSession(id, "commission-hearing:recording", {
			hearingRoomId: id,
			status: "stopped",
			stoppedAt: recordingStoppedAt?.toISOString() ?? now.toISOString(),
		})
		return this.shapeOne(updated!)
	}

	async issueJoinToken(ctx: QlegalSessionContext, id: string): Promise<JoinTokenDto> {
		const row = await this.getVisibleRoom(ctx, id)
		if (row.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", { message: "Hearing is not open" })
		}

		const participantRole: "ena" | "applicant" | null =
			ctx.userId === row.enaUserId
				? "ena"
				: ctx.userId === row.applicantUserId
					? "applicant"
					: null
		if (!participantRole) throw new ORPCError("FORBIDDEN", { message: "Not a hearing party" })

		const ws = this.livekit.livekitWsUrl()
		if (!ws) throw new ORPCError("SERVICE_UNAVAILABLE", { message: "LiveKit is not configured" })

		const displayName = await this.displayNameForUser(ctx.userId)
		const token = await this.livekit.mintParticipantToken({
			roomName: row.livekitRoomName,
			identity: ctx.userId,
			displayName,
			role: participantRole === "ena" ? "ena_host" : "hearing_applicant",
		})

		await db
			.insert(commissionHearingRoomParticipants)
			.values({ hearingRoomId: row.id, userId: ctx.userId })
			.onConflictDoUpdate({
				target: [
					commissionHearingRoomParticipants.hearingRoomId,
					commissionHearingRoomParticipants.userId,
				],
				set: { joinedAt: new Date() },
			})

		return {
			token,
			livekitUrl: ws,
			livekitRoomName: row.livekitRoomName,
			hearingRoomId: row.id,
			participantRole,
			displayName,
		}
	}

	async inviteApplicant(ctx: QlegalSessionContext, input: InviteApplicantInput) {
		assertEnaRole(ctx)
		await this.getRoomForEna(ctx, input.id)
		const token = randomBytes(24).toString("base64url")
		const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
		await db
			.update(commissionHearingRooms)
			.set({
				applicantInviteTokenHash: this.hashInviteToken(token),
				applicantInviteExpiresAt: expiresAt,
				updatedAt: new Date(),
			})
			.where(eq(commissionHearingRooms.id, input.id))

		const inviteUrl = `/commission-hearings/${input.id}/lobby?invite=${encodeURIComponent(token)}`
		return { inviteUrl, expiresAt: expiresAt.toISOString() }
	}

	async lobbyCheck(ctx: QlegalSessionContext, input: LobbyCheckInput): Promise<LobbyCheckResultDto> {
		const [row] = await db
			.select()
			.from(commissionHearingRooms)
			.where(eq(commissionHearingRooms.id, input.id))
			.limit(1)
		if (!row) return { kind: "not_found" as const }

		if (ctx.userId !== row.enaUserId && ctx.userId !== row.applicantUserId) {
			if (!input.inviteToken) return { kind: "forbidden" as const }
			if (!row.applicantInviteTokenHash) return { kind: "invite_invalid" as const }
			if (this.hashInviteToken(input.inviteToken) !== row.applicantInviteTokenHash) {
				return { kind: "invite_invalid" as const }
			}
			if (row.applicantInviteExpiresAt && row.applicantInviteExpiresAt < new Date()) {
				return { kind: "invite_expired" as const }
			}
		}

		if (row.status === "ended") return { kind: "session_ended" as const }
		if (row.status !== "in_session") return { kind: "wrong_status" as const, status: row.status }

		const participantRole: "ena" | "applicant" = ctx.userId === row.enaUserId ? "ena" : "applicant"
		return {
			kind: "ok" as const,
			hearingRoomId: row.id,
			livekitRoomName: row.livekitRoomName,
			participantRole,
			displayName: await this.displayNameForUser(ctx.userId),
			applicantName: await this.displayNameForUser(row.applicantUserId),
			scheduledAt: row.scheduledAt?.toISOString() ?? null,
			status: row.status,
		}
	}

	async recordingStarted(ctx: QlegalSessionContext, input: RecordingStartedInput) {
		assertEnaRole(ctx)
		const startedAt = input.startedAt ? new Date(input.startedAt) : new Date()
		const [updated] = await db
			.update(commissionHearingRooms)
			.set({
				recordingEgressId: input.egressId,
				recordingStartedAt: startedAt,
				updatedAt: new Date(),
			})
			.where(and(eq(commissionHearingRooms.id, input.id), eq(commissionHearingRooms.enaUserId, ctx.userId)))
			.returning()
		if (!updated) throw new ORPCError("NOT_FOUND", { message: "Hearing not found" })
		this.events.emitToSession(input.id, "commission-hearing:recording", {
			hearingRoomId: input.id,
			status: "started",
			startedAt: startedAt.toISOString(),
		})
		return this.shapeOne(updated)
	}

	async recordingStopped(ctx: QlegalSessionContext, input: RecordingStoppedInput) {
		assertEnaRole(ctx)
		const stoppedAt = input.stoppedAt ? new Date(input.stoppedAt) : new Date()
		const [updated] = await db
			.update(commissionHearingRooms)
			.set({
				recordingFileObjectId: input.fileObjectId,
				recordingStoppedAt: stoppedAt,
				updatedAt: new Date(),
			})
			.where(and(eq(commissionHearingRooms.id, input.id), eq(commissionHearingRooms.enaUserId, ctx.userId)))
			.returning()
		if (!updated) throw new ORPCError("NOT_FOUND", { message: "Hearing not found" })
		this.events.emitToSession(input.id, "commission-hearing:recording", {
			hearingRoomId: input.id,
			status: "stopped",
			stoppedAt: stoppedAt.toISOString(),
		})
		return this.shapeOne(updated)
	}

	async listChat(ctx: QlegalSessionContext, id: string): Promise<ChatMessageDto[]> {
		await this.getVisibleRoom(ctx, id)
		const rows = await db
			.select({
				id: commissionHearingMessages.id,
				hearingRoomId: commissionHearingMessages.hearingRoomId,
				senderUserId: commissionHearingMessages.senderUserId,
				senderName: users.name,
				body: commissionHearingMessages.body,
				createdAt: commissionHearingMessages.createdAt,
			})
			.from(commissionHearingMessages)
			.innerJoin(users, eq(users.id, commissionHearingMessages.senderUserId))
			.where(eq(commissionHearingMessages.hearingRoomId, id))
			.orderBy(commissionHearingMessages.createdAt)
		return rows.map(r => ({ ...r, createdAt: r.createdAt.toISOString() }))
	}

	async sendChat(ctx: QlegalSessionContext, id: string, body: string): Promise<ChatMessageDto> {
		await this.getVisibleRoom(ctx, id)
		const [inserted] = await db
			.insert(commissionHearingMessages)
			.values({ hearingRoomId: id, senderUserId: ctx.userId, body })
			.returning()
		const msg: ChatMessageDto = {
			id: inserted!.id,
			hearingRoomId: inserted!.hearingRoomId,
			senderUserId: inserted!.senderUserId,
			senderName: await this.displayNameForUser(ctx.userId),
			body: inserted!.body,
			createdAt: inserted!.createdAt.toISOString(),
		}
		this.events.emitToSession(id, "commission-hearing:chat", msg)
		return msg
	}

	async createRoomForApplication(
		applicationId: string,
		scheduledAt: Date,
		instructions: string | undefined,
		enaUserId: string
	): Promise<HearingRow> {
		const [application] = await db
			.select()
			.from(enpCommissionApplications)
			.where(eq(enpCommissionApplications.id, applicationId))
			.limit(1)
		if (!application) throw new ORPCError("NOT_FOUND", { message: "Commission application not found" })

		const [existing] = await db
			.select()
			.from(commissionHearingRooms)
			.where(eq(commissionHearingRooms.applicationId, applicationId))
			.limit(1)
		if (existing) {
			const [updated] = await db
				.update(commissionHearingRooms)
				.set({ scheduledAt, instructions: instructions ?? null, enaUserId, updatedAt: new Date() })
				.where(eq(commissionHearingRooms.id, existing.id))
				.returning()
			return updated!
		}

		const id = randomUUID()
		const [created] = await db
			.insert(commissionHearingRooms)
			.values({
				id,
				applicationId,
				enaUserId,
				applicantUserId: application.applicantUserId,
				livekitRoomName: `qlegal-hearing-${id}`,
				scheduledAt,
				instructions: instructions ?? null,
			})
			.returning()
		return created!
	}

	private async getVisibleRoom(ctx: QlegalSessionContext, id: string): Promise<HearingRow> {
		if (!ctx.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select()
			.from(commissionHearingRooms)
			.where(
				and(
					eq(commissionHearingRooms.id, id),
					or(
						eq(commissionHearingRooms.enaUserId, ctx.userId),
						eq(commissionHearingRooms.applicantUserId, ctx.userId)
					)
				)
			)
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Hearing not found" })
		return row
	}

	private async getRoomForEna(ctx: QlegalSessionContext, id: string): Promise<HearingRow> {
		const [row] = await db
			.select()
			.from(commissionHearingRooms)
			.where(and(eq(commissionHearingRooms.id, id), eq(commissionHearingRooms.enaUserId, ctx.userId)))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Hearing not found" })
		return row
	}

	private async shapeMany(rows: HearingRow[]): Promise<CommissionHearingDto[]> {
		return Promise.all(rows.map(row => this.shapeOne(row)))
	}

	private async shapeOne(row: HearingRow): Promise<CommissionHearingDto> {
		const [applicant] = await db.select().from(users).where(eq(users.id, row.applicantUserId)).limit(1)
		return {
			id: row.id,
			applicationId: row.applicationId,
			enaUserId: row.enaUserId,
			applicantUserId: row.applicantUserId,
			applicantName: applicant?.name ?? "Applicant",
			applicantEmail: applicant?.email ?? "",
			livekitRoomName: row.livekitRoomName,
			scheduledAt: row.scheduledAt?.toISOString() ?? null,
			instructions: row.instructions,
			status: row.status,
			startedAt: row.startedAt?.toISOString() ?? null,
			endedAt: row.endedAt?.toISOString() ?? null,
			recordingActive: Boolean(row.recordingEgressId && !row.recordingStoppedAt),
			lobbyPath: `/commission-hearings/${row.id}/lobby`,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}
	}

	private async displayNameForUser(userId: string): Promise<string> {
		const [user] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, userId)).limit(1)
		return user?.name || user?.email || "Participant"
	}

	private hashInviteToken(token: string): string {
		return createHash("sha256").update(token).digest("hex")
	}
}
