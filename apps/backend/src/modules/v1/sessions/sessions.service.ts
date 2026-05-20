import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { promises as fs } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { Inject, Injectable, Logger, forwardRef } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import type { Response } from "express"
import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm"

import type {
	JoinTokenPayload,
	LobbyCheckResult,
	NotarialSession,
	SessionChatMessage,
	SessionStatus,
} from "@repo/contracts"
import {
	accounts,
	appointmentDocuments,
	appointments,
	clientProfiles,
	enpProfiles,
	fileObjects,
	hypervergeTransactions,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	sessionRoomGuests,
	sessionMessages,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { doconchainOrgEmailFallback, env } from "@/config/env.config"
import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"

import { AppointmentsService } from "../appointments/appointments.service"
import { EventsService } from "../events/events.service"
import { FilesService } from "../files/files.service"
import { dateToIsoOrNull, isValidDate } from "@/utils/safe-timestamp"

function sha256Hex(value: string): string {
	return createHash("sha256").update(value, "utf8").digest("hex")
}

function fileNameFromS3Key(key: string): string {
	const parts = key.split("/")
	return parts[parts.length - 1] ?? key
}

/** Basename for DocOnChain multipart upload — must end in `.pdf` and avoid path separators. */
function doconchainMeetingPdfFilename(fileRow: typeof fileObjects.$inferSelect | undefined): string {
	const fromKey = fileRow?.s3Key ? fileNameFromS3Key(fileRow.s3Key).trim() : ""
	let n = fromKey || "document.pdf"
	n = n.replace(/[/\\]/g, "-").replace(/\0/g, "")
	if (!n.toLowerCase().endsWith(".pdf")) {
		const stem = n.replace(/\.[^.]+$/, "")
		n = `${stem || "document"}.pdf`
	}
	if (n.length > 200) n = n.slice(-200)
	return n
}

function mapSessionStatus(row: typeof sessionRooms.$inferSelect, appointmentStatus: string): SessionStatus {
	if (row.endedAt) return "completed"
	if (appointmentStatus === "in_session") return "active"
	return "scheduled"
}

@Injectable()
export class SessionsService {
	private readonly log = new Logger(SessionsService.name)

	constructor(
		private readonly livekit: LiveKitTokenService,
		private readonly events: EventsService,
		private readonly files: FilesService,
		private readonly dc: DoconchainAdapterService,
		@Inject(forwardRef(() => AppointmentsService))
		private readonly appointments: AppointmentsService
	) {}

	async ensureRoomForAppointment(appointmentId: string): Promise<void> {
		const [apt] = await db.select().from(appointments).where(eq(appointments.id, appointmentId)).limit(1)
		if (!apt || apt.status !== "in_session") return

		const [existing] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (existing) return

		const livekitRoomName = `qlegal-apt-${appointmentId}`
		const now = new Date()
		await db.insert(sessionRooms).values({
			appointmentId,
			livekitRoomName,
			startedAt: now,
			createdAt: now,
			updatedAt: now,
		})
	}

	async endRoomForAppointment(appointmentId: string): Promise<void> {
		const now = new Date()
		await db
			.update(sessionRooms)
			.set({ endedAt: now, updatedAt: now })
			.where(and(eq(sessionRooms.appointmentId, appointmentId), isNull(sessionRooms.endedAt)))
	}

	async lobbyCheck(ctx: QlegalSessionContext | null, input: { appointmentId: string; guestInviteToken?: string }): Promise<LobbyCheckResult> {
		if (!ctx?.userId) return { kind: "unauthenticated" }

		const [apt] = await db.select().from(appointments).where(eq(appointments.id, input.appointmentId)).limit(1)
		if (!apt) return { kind: "not_found" }

		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, input.appointmentId))
			.limit(1)

		if (apt.status !== "in_session") {
			return { kind: "wrong_status", status: apt.status }
		}
		if (!room) {
			return { kind: "wrong_status", status: apt.status }
		}
		if (room.endedAt) {
			return { kind: "session_ended" }
		}

		const isEnp = ctx.userId === apt.enpUserId
		const isClient = ctx.userId === apt.clientUserId

		if (isEnp || isClient) {
			const role = isEnp ? "enp" : "client"
			const idv = await this.assertIdentityOk(ctx.userId, role === "enp" ? "enp" : "client")
			if (!idv.ok) return { kind: "identity_required", detail: idv.detail }
			const displayName = await this.loadDisplayName(ctx.userId)
			return {
				kind: "ok",
				sessionRoomId: room.id,
				livekitRoomName: room.livekitRoomName,
				participantRole: role,
				displayName,
			}
		}

		if (!input.guestInviteToken?.trim()) {
			return { kind: "forbidden" }
		}

		const guestOk = await this.verifyGuestInvite(room, input.guestInviteToken.trim())
		if (guestOk === "invalid") return { kind: "guest_invite_invalid" }
		if (guestOk === "expired") return { kind: "guest_invite_expired" }

		const google = await this.hasGoogleAccount(ctx.userId)
		if (!google) return { kind: "guest_requires_google" }

		const hv = await this.hasSuccessfulHyperverge(ctx.userId)
		if (!hv) {
			return { kind: "identity_required", detail: "Complete Hyperverge identity verification before joining as a guest." }
		}

		const displayName = await this.loadDisplayName(ctx.userId)
		return {
			kind: "ok",
			sessionRoomId: room.id,
			livekitRoomName: room.livekitRoomName,
			participantRole: "guest_signer",
			displayName,
		}
	}

	async issueJoinToken(ctx: QlegalSessionContext | null, appointmentId: string): Promise<JoinTokenPayload> {
		const lobby = await this.lobbyCheck(ctx, { appointmentId })
		if (lobby.kind !== "ok") {
			const detail = "detail" in lobby ? lobby.detail : undefined
			throw new ORPCError("FORBIDDEN", {
				message: `Lobby check failed: ${lobby.kind}${detail ? ` - ${detail}` : ""}`,
			})
		}
		if (lobby.participantRole === "guest_signer") {
			throw new ORPCError("FORBIDDEN", { message: "Use the guest join-token endpoint for guest signers" })
		}
		return this.mintJoinPayload(ctx!.userId, lobby)
	}

	async issueGuestJoinToken(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string; guestInviteToken: string }
	): Promise<JoinTokenPayload> {
		const lobby = await this.lobbyCheck(ctx, {
			appointmentId: input.appointmentId,
			guestInviteToken: input.guestInviteToken,
		})
		if (lobby.kind !== "ok") {
			const detail = "detail" in lobby ? lobby.detail : undefined
			throw new ORPCError("FORBIDDEN", {
				message: `Guest lobby check failed: ${lobby.kind}${detail ? ` - ${detail}` : ""}`,
			})
		}
		if (lobby.participantRole !== "guest_signer") {
			throw new ORPCError("BAD_REQUEST", { message: "Guest invite token is only for non-party participants" })
		}

		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, input.appointmentId))
			.limit(1)
		if (!room) throw new ORPCError("NOT_FOUND", { message: "Session room not found" })

		await db
			.insert(sessionRoomGuests)
			.values({ sessionRoomId: room.id, userId: ctx!.userId, createdAt: new Date() })
			.onConflictDoNothing()

		return this.mintJoinPayload(ctx!.userId, lobby)
	}

	async enableGuestSigner(ctx: QlegalSessionContext | null, sessionRoomId: string): Promise<{ guestInviteToken: string; expiresAt: string }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [room] = await db.select().from(sessionRooms).where(eq(sessionRooms.id, sessionRoomId)).limit(1)
		if (!room) throw new ORPCError("NOT_FOUND", { message: "Session room not found" })

		const [apt] = await db.select().from(appointments).where(eq(appointments.id, room.appointmentId)).limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (ctx.userId !== apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the assigned ENP can create a guest invite" })
		}
		if (apt.status !== "in_session" || room.endedAt) {
			throw new ORPCError("BAD_REQUEST", { message: "Guest invite is only available during an active session" })
		}

		const token = randomBytes(24).toString("base64url")
		const hash = sha256Hex(token)
		const expiresAt = new Date(Date.now() + 48 * 3600_000)
		const now = new Date()

		await db
			.update(sessionRooms)
			.set({
				guestInviteTokenHash: hash,
				guestInviteExpiresAt: expiresAt,
				updatedAt: now,
			})
			.where(eq(sessionRooms.id, sessionRoomId))

		return { guestInviteToken: token, expiresAt: expiresAt.toISOString() }
	}

	async listSessionChat(ctx: QlegalSessionContext | null, sessionRoomId: string): Promise<SessionChatMessage[]> {
		await this.assertSessionChatAccess(ctx, sessionRoomId)

		const rows = await db
			.select({
				id: sessionMessages.id,
				sessionRoomId: sessionMessages.sessionRoomId,
				senderUserId: sessionMessages.senderUserId,
				body: sessionMessages.body,
				createdAt: sessionMessages.createdAt,
			})
			.from(sessionMessages)
			.where(eq(sessionMessages.sessionRoomId, sessionRoomId))
			.orderBy(desc(sessionMessages.createdAt))
			.limit(200)

		const senderIds = [...new Set(rows.map(r => r.senderUserId))]
		const names = await this.loadDisplayNames(senderIds)

		return rows.reverse().map(r => ({
			id: r.id,
			sessionRoomId: r.sessionRoomId,
			senderUserId: r.senderUserId,
			senderName: names.get(r.senderUserId) ?? "User",
			body: r.body,
			createdAt: r.createdAt.toISOString(),
		}))
	}

	async sendSessionChat(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string,
		body: string
	): Promise<SessionChatMessage> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [r0] = await db.select().from(sessionRooms).where(eq(sessionRooms.id, sessionRoomId)).limit(1)
		if (!r0) throw new ORPCError("NOT_FOUND", { message: "Session room not found" })
		if (r0.endedAt) throw new ORPCError("BAD_REQUEST", { message: "Session has ended" })

		await this.assertSessionChatAccess(ctx, sessionRoomId)

		const now = new Date()
		const [inserted] = await db
			.insert(sessionMessages)
			.values({
				sessionRoomId,
				senderUserId: ctx.userId,
				body,
				createdAt: now,
			})
			.returning()

		if (!inserted) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to save message" })

		const senderName = await this.loadDisplayName(ctx.userId)
		const dto: SessionChatMessage = {
			id: inserted.id,
			sessionRoomId: inserted.sessionRoomId,
			senderUserId: inserted.senderUserId,
			senderName,
			body: inserted.body,
			createdAt: inserted.createdAt.toISOString(),
		}

		this.events.emitToSession(sessionRoomId, "session:chat", dto)
		return dto
	}

	async ensureDocoChainToken(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<{ ready: boolean }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(meetingId, ctx.userId)
		if (!auth.isEnp) {
			return { ready: false }
		}
		try {
			this.dc.clearTokenCacheForEmail(auth.enpEmail)
			await this.dc.getAccessToken(auth.enpEmail, { allowMock: false })
			return { ready: true }
		} catch {
			// Token warmup should never block UX.
			return { ready: false }
		}
	}

	async uploadMeetingDocument(
		ctx: QlegalSessionContext | null,
		input: {
			meetingId: string
			name: string
			file: string
			mimeType: string
			size: number
			description?: string
			notarizationType: "ACKNOWLEDGMENT" | "AFFIRMATION" | "JURAT" | "SIGNATURE_WITNESSING"
			fees: number
		}
	): Promise<{
		fileObjectId: string
		quicksignProjectId: string | null
		docoChainProjectUuid: string | null
		docoChain: { projectCreated: boolean; pendingManual: boolean }
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(input.meetingId, ctx.userId)
		if (!auth.isEnp) {
			throw new ORPCError("FORBIDDEN", { message: "Only meeting ENP can upload notarization documents" })
		}
		const payload = this.decodeAndValidatePdf(input.file, input.mimeType, input.size)
		const fileObjectId = await this.storeMeetingPdf({
			enpUserId: auth.enpUserId,
			subOrgId: auth.enpSubOrgId,
			filename: input.name,
			buffer: payload,
			mimeType: "application/pdf",
		})
		await db.insert(appointmentDocuments).values({
			appointmentId: auth.appointment.id,
			fileObjectId,
			createdAt: new Date(),
		})
		return this.createDocoChainProjectInternal({
			meetingId: input.meetingId,
			documentId: fileObjectId,
			description: input.description,
			notarizationType: input.notarizationType,
			fees: input.fees,
			auth,
		})
	}

	async importVaultFolderToMeeting(
		ctx: QlegalSessionContext | null,
		input: {
			meetingId: string
			folderId: string
			notarizationType: "ACKNOWLEDGMENT" | "AFFIRMATION" | "JURAT" | "SIGNATURE_WITNESSING"
			description?: string
			fees: number
			files: Array<{ name: string; path: string; file: string; mimeType: string; size: number }>
		}
	): Promise<{
		importedCount: number
		skipped: Array<{ name: string; path: string; reason: string }>
		documents: Array<{
			fileObjectId: string
			quicksignProjectId: string | null
			docoChainProjectUuid: string | null
			docoChain: { projectCreated: boolean; pendingManual: boolean }
		}>
		docoChain: { projectCreated: boolean; pendingManual: boolean }
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!input.folderId.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "folderId is required" })
		}
		const auth = await this.assertMeetingParticipantAccess(input.meetingId, ctx.userId)
		if (!auth.isEnp) {
			throw new ORPCError("FORBIDDEN", { message: "Only meeting ENP can import notarization documents" })
		}

		const skipped: Array<{ name: string; path: string; reason: string }> = []
		const candidates: Array<{ name: string; path: string; file: string; mimeType: string; size: number }> = []
		for (const item of input.files) {
			if (candidates.length >= 40) {
				skipped.push({ name: item.name, path: item.path, reason: "Batch limit exceeded (max 40 PDFs)." })
				continue
			}
			const lower = item.name.toLowerCase()
			if (!lower.endsWith(".pdf")) {
				skipped.push({ name: item.name, path: item.path, reason: "Skipped non-PDF file." })
				continue
			}
			if (item.size > 10 * 1024 * 1024) {
				skipped.push({ name: item.name, path: item.path, reason: "Skipped file larger than 10MB." })
				continue
			}
			if (item.size <= 0) {
				skipped.push({ name: item.name, path: item.path, reason: "Skipped empty file." })
				continue
			}
			candidates.push(item)
		}

		const documents: Array<{
			fileObjectId: string
			quicksignProjectId: string | null
			docoChainProjectUuid: string | null
			docoChain: { projectCreated: boolean; pendingManual: boolean }
		}> = []
		for (const item of candidates) {
			try {
				const uploaded = await this.uploadMeetingDocument(ctx, {
					meetingId: input.meetingId,
					name: item.name,
					file: item.file,
					mimeType: item.mimeType,
					size: item.size,
					description: input.description,
					notarizationType: input.notarizationType,
					fees: input.fees,
				})
				documents.push(uploaded)
			} catch (e) {
				const reason = e instanceof Error ? e.message : "Failed to import file"
				skipped.push({ name: item.name, path: item.path, reason })
			}
		}

		return {
			importedCount: documents.length,
			skipped,
			documents,
			docoChain: {
				projectCreated: documents.length > 0,
				pendingManual: false,
			},
		}
	}

	async createDocoChainProject(
		ctx: QlegalSessionContext | null,
		documentId: string,
		meetingId: string
	): Promise<{
		fileObjectId: string
		quicksignProjectId: string | null
		docoChainProjectUuid: string | null
		docoChain: { projectCreated: boolean; pendingManual: boolean }
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(meetingId, ctx.userId)
		if (!auth.isEnp) {
			throw new ORPCError("FORBIDDEN", { message: "Only meeting ENP can create Doconchain project" })
		}
		return this.createDocoChainProjectInternal({
			meetingId,
			documentId,
			auth,
		})
	}

	async addDocoChainProjectSigner(
		ctx: QlegalSessionContext | null,
		input: {
			documentId: string
			meetingId: string
			email: string
			firstName: string
			lastName: string
			sequence: number
		}
	): Promise<{ ok: boolean }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(input.meetingId, ctx.userId)
		if (!auth.isEnp) {
			throw new ORPCError("FORBIDDEN", { message: "Only meeting ENP can sync signers" })
		}
		const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1)
		if (!existingUser) {
			throw new ORPCError("BAD_REQUEST", { message: "Signer email is not a registered user" })
		}
		const project = await this.loadMeetingProject(input.documentId, input.meetingId, auth.enpUserId)
		if (!project.doconchainProjectUuid) {
			throw new ORPCError("BAD_REQUEST", { message: "Doconchain project is not ready for this document" })
		}

		const [dupSigner] = await db
			.select({ id: quicksignSigners.id })
			.from(quicksignSigners)
			.where(and(eq(quicksignSigners.projectId, project.id), eq(quicksignSigners.email, input.email)))
			.limit(1)
		if (dupSigner) {
			this.log.log(
				`[meeting-signer] skip duplicate meetingId=${input.meetingId} documentId=${input.documentId} email=${input.email.trim()} dcProject=${project.doconchainProjectUuid ?? "?"} meetingSigningProject=${project.id}`,
			)
			return { ok: true }
		}

		const assignedSequence = input.sequence
		if (!Number.isInteger(assignedSequence) || assignedSequence < 1) {
			throw new ORPCError("BAD_REQUEST", { message: "Signing order must be a positive whole number (matches DocOnChain sequence)." })
		}

		const [seqOccupant] = await db
			.select({ email: quicksignSigners.email })
			.from(quicksignSigners)
			.where(and(eq(quicksignSigners.projectId, project.id), eq(quicksignSigners.sequenceOrder, assignedSequence)))
			.limit(1)
		const seqTakenByOther =
			seqOccupant &&
			seqOccupant.email.trim().toLowerCase() !== input.email.trim().toLowerCase()
		if (seqTakenByOther) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Signing order ${assignedSequence} is already used by another signer in this project.`,
			})
		}

		const token = await this.getDocoChainTokenWithRetry(auth.enpEmail, { allowOrgFallback: false })
		const isMeetingEnp =
			input.email.trim().toLowerCase() === auth.enpEmail.trim().toLowerCase()
		try {
			await this.dc.addSigner({
				token,
				projectUuid: project.doconchainProjectUuid,
				email: input.email,
				firstName: input.firstName,
				lastName: input.lastName,
				sequence: assignedSequence,
				signerType: isMeetingEnp ? "ME" : "GUEST",
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`[meeting-signer] DocOnChain add signer failed meetingId=${input.meetingId} documentId=${input.documentId} dcProject=${project.doconchainProjectUuid ?? "?"}: ${msg.slice(0, 320)}`,
			)
			throw new ORPCError("BAD_REQUEST", {
				message: `DocOnChain could not add signer: ${msg.slice(0, 400)}`,
			})
		}
		await db
			.insert(quicksignSigners)
			.values({
				projectId: project.id,
				firstName: input.firstName,
				lastName: input.lastName,
				email: input.email,
				sequenceOrder: assignedSequence,
				createdAt: new Date(),
				updatedAt: new Date(),
			})
			.onConflictDoNothing()

		const [projFresh] = await db
			.select({ plotCompletedAt: quicksignProjects.plotCompletedAt })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, project.id))
			.limit(1)
		if (projFresh?.plotCompletedAt) {
			const now = new Date()
			try {
				await db
					.insert(meetingSignatureRequests)
					.values({
						appointmentId: input.meetingId,
						documentFileObjectId: input.documentId,
						signerUserId: existingUser.id,
						status: "pending",
						createdAt: now,
						updatedAt: now,
					})
					.onConflictDoNothing({
						target: [
							meetingSignatureRequests.appointmentId,
							meetingSignatureRequests.documentFileObjectId,
							meetingSignatureRequests.signerUserId,
						],
					})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`meeting_signature_requests insert skipped after add signer: ${msg}`)
			}
		}
		this.log.log(
			`[meeting-signer] added meetingId=${input.meetingId} documentId=${input.documentId} sequence=${assignedSequence} email=${input.email.trim()} name=${input.firstName} ${input.lastName} dcProject=${project.doconchainProjectUuid ?? "?"} meetingSigningProject=${project.id}`,
		)
		return { ok: true }
	}

	/**
	 * DocOnChain link is recipient-specific ({@link DoconchainAdapterService.getSignLink} passes `email`).
	 * Callers may only request a link for **their own** login email so each signer opens signing as themselves.
	 */
	async generateDocoChainSignLink(
		ctx: QlegalSessionContext | null,
		input: { documentId: string; meetingId: string; signerEmail: string }
	): Promise<{ signLink: string }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(input.meetingId, ctx.userId)
		const [callerRow] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)
		const callerEmail = callerRow?.email?.trim().toLowerCase()
		if (!callerEmail) throw new ORPCError("BAD_REQUEST", { message: "User email not available" })

		const requestedEmail = input.signerEmail.trim().toLowerCase()
		if (requestedEmail !== callerEmail) {
			throw new ORPCError("FORBIDDEN", {
				message: "You can only generate a DocOnChain signing link for your own login email.",
			})
		}

		const project = await this.loadMeetingProject(input.documentId, input.meetingId, auth.enpUserId)
		if (!project.doconchainProjectUuid) throw new ORPCError("BAD_REQUEST", { message: "Project not ready" })

		await this.assertMeetingDocumentTurnForSignLink(
			ctx.userId,
			requestedEmail,
			input.meetingId,
			input.documentId,
			auth.enpUserId,
			project
		)
		const token = await this.getDocoChainTokenWithRetry(auth.enpEmail)
		try {
			const signLink = await this.dc.getSignLink({
				token,
				projectUuid: project.doconchainProjectUuid,
				email: input.signerEmail,
			})
			return { signLink }
		} catch (e) {
			const msg = e instanceof Error ? e.message : "DocOnChain sign link failed"
			throw new ORPCError("BAD_REQUEST", { message: msg })
		}
	}

	async generateDocoChainPlotLink(
		ctx: QlegalSessionContext | null,
		input: { documentId: string; meetingId: string }
	): Promise<{ plotLink: string }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(input.meetingId, ctx.userId)
		if (!auth.isEnp) throw new ORPCError("FORBIDDEN", { message: "Only meeting ENP can generate plot links" })
		const project = await this.loadMeetingProject(input.documentId, input.meetingId, auth.enpUserId)
		if (!project.doconchainProjectUuid) throw new ORPCError("BAD_REQUEST", { message: "Project not ready" })
		const token = await this.getDocoChainTokenWithRetry(auth.enpEmail)
		const plotLink = await this.dc.getPlotLink({ token, projectUuid: project.doconchainProjectUuid })
		return { plotLink }
	}

	async markMeetingDocumentPlotted(
		ctx: QlegalSessionContext | null,
		input: { documentId: string; meetingId: string }
	): Promise<{ ok: boolean }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(input.meetingId, ctx.userId)
		if (!auth.isEnp) throw new ORPCError("FORBIDDEN", { message: "Only meeting ENP can mark plotting complete" })
		const project = await this.loadMeetingProject(input.documentId, input.meetingId, auth.enpUserId)
		await db
			.update(quicksignProjects)
			.set({ plotCompletedAt: new Date(), updatedAt: new Date() })
			.where(eq(quicksignProjects.id, project.id))
		await this.seedMeetingSignatureRequestsAfterPlot({
			meetingId: input.meetingId,
			documentFileObjectId: input.documentId,
			projectId: project.id,
			enpUserId: auth.enpUserId,
		})
		return { ok: true }
	}

	async markSignedForCurrentUser(
		ctx: QlegalSessionContext | null,
		input: { meetingId: string; documentId: string }
	): Promise<{ ok: boolean }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(input.meetingId, ctx.userId)
		const project = await this.loadMeetingProject(input.documentId, input.meetingId, auth.enpUserId)

		const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, ctx.userId)).limit(1)
		const userEmailLower = u?.email?.trim().toLowerCase() ?? null

		const logSignStep = (
			step: string,
			extra?: { sealed?: boolean; previousReqStatus?: string | null },
		) => {
			const sealHint = extra?.sealed ? " sealedProject=1" : ""
			const prev = extra?.previousReqStatus != null ? ` priorReq=${extra.previousReqStatus}` : ""
			this.log.log(
				`${step}` +
					` meetingId=${input.meetingId} documentId=${input.documentId} userId=${ctx.userId}` +
					` email=${userEmailLower ?? "?"}` +
					` dcProject=${project.doconchainProjectUuid ?? "?"} meetingSigningProject=${project.id}` +
					prev +
					sealHint,
			)
		}

		/** Mirror signed-at onto the per-email DocOnChain signer list row (DB table `quicksign_signers` — used for meetings, not the standalone QuickSign product). */
		const mirrorMeetingSignerLedgerSignedAt = async (when: Date) => {
			if (!userEmailLower) return
			await db
				.update(quicksignSigners)
				.set({ signedAt: when, updatedAt: when })
				.where(
					and(
						eq(quicksignSigners.projectId, project.id),
						sql`lower(trim(${quicksignSigners.email})) = ${userEmailLower}`
					)
				)
		}

		const now = new Date()

		/** ENP seal step may have no per-email signer row — stamp meeting signing project so list APIs still show "Signed". */
		const sealProjectIfEnp = async () => {
			if (ctx.userId !== auth.enpUserId) return
			try {
				await db
					.update(quicksignProjects)
					.set({ completedAt: now, updatedAt: now })
					.where(eq(quicksignProjects.id, project.id))
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`markSignedForCurrentUser: completedAt stamp failed (${msg.slice(0, 160)})`)
			}
		}

		/** When `meeting_signature_requests` is missing or errors, still mirror signer ledger + seal so the UI can refresh. */
		const finishWithoutInternalTable = async (reason: string, err: unknown) => {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`markSignedForCurrentUser: ${reason} — mirroring meeting signer ledger only (${msg.slice(0, 200)})`)
			await mirrorMeetingSignerLedgerSignedAt(now)
			const didSeal = ctx.userId === auth.enpUserId
			await sealProjectIfEnp()
			logSignStep(`[meeting-doc-sign] recorded (fallback mirror) ${reason}`, { sealed: didSeal })
			return { ok: true }
		}

		let myRow: (typeof meetingSignatureRequests.$inferSelect) | undefined
		try {
			const rows = await db
				.select()
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, input.meetingId),
						eq(meetingSignatureRequests.documentFileObjectId, input.documentId),
						eq(meetingSignatureRequests.signerUserId, ctx.userId)
					)
				)
				.limit(1)
			myRow = rows[0]
		} catch (e) {
			return finishWithoutInternalTable("meeting_signature_requests read failed", e)
		}

		if (!myRow) {
			let anyRow: { id: string } | undefined
			try {
				const anyRows = await db
					.select({ id: meetingSignatureRequests.id })
					.from(meetingSignatureRequests)
					.where(
						and(
							eq(meetingSignatureRequests.appointmentId, input.meetingId),
							eq(meetingSignatureRequests.documentFileObjectId, input.documentId)
						)
					)
					.limit(1)
				anyRow = anyRows[0]
			} catch (e) {
				return finishWithoutInternalTable("meeting_signature_requests scope read failed", e)
			}

			if (!anyRow) {
				await mirrorMeetingSignerLedgerSignedAt(now)
				// Principals may be tracked only on DocOnChain signer list rows; notary has no row there — persist ENP as signed
				// so listMeetingDocumentSigners can show the seal step as done.
				try {
					await db
						.insert(meetingSignatureRequests)
						.values({
							appointmentId: input.meetingId,
							documentFileObjectId: input.documentId,
							signerUserId: ctx.userId,
							status: "signed",
							signedAt: now,
							createdAt: now,
							updatedAt: now,
						})
						.onConflictDoUpdate({
							target: [
								meetingSignatureRequests.appointmentId,
								meetingSignatureRequests.documentFileObjectId,
								meetingSignatureRequests.signerUserId,
							],
							set: { status: "signed", signedAt: now, updatedAt: now },
						})
				} catch {
					// Table missing / degraded — mirror above was best effort for principals with matching emails.
				}
				const didSeal0 = ctx.userId === auth.enpUserId
				await sealProjectIfEnp()
				logSignStep("[meeting-doc-sign] recorded (no prior req row, upserted signed)", {
					sealed: didSeal0,
				})
				return { ok: true }
			}

			try {
				await db
					.insert(meetingSignatureRequests)
					.values({
						appointmentId: input.meetingId,
						documentFileObjectId: input.documentId,
						signerUserId: ctx.userId,
						status: "signed",
						signedAt: now,
						createdAt: now,
						updatedAt: now,
					})
					.onConflictDoUpdate({
						target: [
							meetingSignatureRequests.appointmentId,
							meetingSignatureRequests.documentFileObjectId,
							meetingSignatureRequests.signerUserId,
						],
						set: { status: "signed", signedAt: now, updatedAt: now },
					})
			} catch (e) {
				return finishWithoutInternalTable("meeting_signature_requests upsert failed", e)
			}
			await mirrorMeetingSignerLedgerSignedAt(now)
			const didSeal1 = ctx.userId === auth.enpUserId
			await sealProjectIfEnp()
			logSignStep("[meeting-doc-sign] recorded (insert/update req + mirror)", { sealed: didSeal1 })
			return { ok: true }
		}

		if (myRow.status === "signed") {
			const didSealDup = ctx.userId === auth.enpUserId
			await sealProjectIfEnp()
			logSignStep("[meeting-doc-sign] noop (already signed in meeting_signature_requests)", {
				sealed: didSealDup,
				previousReqStatus: "signed",
			})
			return { ok: true }
		}

		try {
			await db
				.update(meetingSignatureRequests)
				.set({ status: "signed", signedAt: now, updatedAt: now })
				.where(eq(meetingSignatureRequests.id, myRow.id))
		} catch (e) {
			return finishWithoutInternalTable("meeting_signature_requests update failed", e)
		}

		await mirrorMeetingSignerLedgerSignedAt(now)
		const didSeal2 = ctx.userId === auth.enpUserId
		await sealProjectIfEnp()
		logSignStep(`[meeting-doc-sign] recorded (req ${myRow.status}→signed)`, {
			sealed: didSeal2,
			previousReqStatus: myRow.status,
		})
		return { ok: true }
	}

	async listMeetingSignerParticipants(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<Array<{ userId: string; displayName: string; email: string; role: "enp" | "client" | "guest_signer" }>> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(meetingId, ctx.userId, { allowReadWhenEnded: true })
		const [clientUser] = await db
			.select({
				userId: users.id,
				email: users.email,
				displayName: users.name,
			})
			.from(users)
			.where(eq(users.id, auth.appointment.clientUserId))
			.limit(1)
		const [enpUser] = await db
			.select({
				userId: users.id,
				email: users.email,
				displayName: users.name,
			})
			.from(users)
			.where(eq(users.id, auth.appointment.enpUserId))
			.limit(1)

		const rows: Array<{ userId: string; displayName: string; email: string; role: "enp" | "client" | "guest_signer" }> = []
		if (enpUser) {
			rows.push({
				userId: enpUser.userId,
				displayName: enpUser.displayName?.trim() || "ENP",
				email: enpUser.email,
				role: "enp",
			})
		}
		if (clientUser) {
			rows.push({
				userId: clientUser.userId,
				displayName: clientUser.displayName?.trim() || "Client",
				email: clientUser.email,
				role: "client",
			})
		}
		return rows
	}

	/** Same-origin proxy: DocOnChain vault `GET /vault/items/{listRowUuid}/download` (streams sealed PDF). */
	meetingNotarizedPdfProxyPath(meetingId: string, documentId: string): string {
		const qs = new URLSearchParams({ meetingId, documentId })
		return `/api/v1/sessions/meeting/documents/notarized-pdf?${qs.toString()}`
	}

	async streamMeetingNotarizedPdf(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		res: Response,
	): Promise<void> {
		if (!ctx?.userId) {
			res.status(401).json({ message: "Authentication required" })
			return
		}
		if (!meetingId || !documentId) {
			res.status(400).json({ message: "meetingId and documentId are required" })
			return
		}
		let auth
		let project
		try {
			auth = await this.assertMeetingParticipantAccess(meetingId, ctx.userId, { allowReadWhenEnded: true })
			project = await this.loadMeetingProject(documentId, meetingId, auth.enpUserId)
		} catch (e) {
			if (e instanceof ORPCError) {
				const code = String(e.code ?? "")
				const status =
					code === "UNAUTHORIZED" ? 401 : code === "FORBIDDEN" ? 403 : code === "NOT_FOUND" ? 404 : 400
				res.status(status).json({ message: e.message })
				return
			}
			throw e
		}
		if (!project.doconchainProjectUuid) {
			res.status(400).json({ message: "DocOnChain project not linked" })
			return
		}
		const ownerUserIds = [...new Set([project.enpUserId, auth.enpUserId].filter(Boolean))]
		const tokenEmails: string[] = []
		for (const uid of ownerUserIds) {
			const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, uid)).limit(1)
			const em = u?.email?.trim()
			if (em && !tokenEmails.some(x => x.toLowerCase() === em.toLowerCase())) tokenEmails.push(em)
		}
		const orgFb = doconchainOrgEmailFallback()?.trim()
		if (orgFb && !tokenEmails.some(x => x.toLowerCase() === orgFb.toLowerCase())) {
			tokenEmails.push(orgFb)
		}
		for (const tokenEmail of tokenEmails) {
			const token = await this.dc.getAccessToken(tokenEmail, { allowMock: true })
			if (!token || token.startsWith("mock_dc_token_")) continue
			const ok = await this.dc.streamVaultNotarizedPdfToResponse({
				token,
				projectUuid: project.doconchainProjectUuid,
				res,
			})
			if (ok) return
		}
		if (!res.headersSent) {
			res.status(503).json({
				message:
					"Notarized PDF is not available from DocOnChain yet. Wait for vault sync or Document Completed, then refresh.",
			})
		}
	}

	async listMeetingDocumentSigners(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
	): Promise<{
		signers: Array<{
			email: string
			displayName: string
			sequence: number
			role: "notary" | "principal" | "witness"
			signedAt: string | null
			status: "signed" | "current" | "waiting"
		}>
		persistedSignerCount: number
		signedCount: number
		totalCount: number
		completed: boolean
		plotCompletedAt: string | null
		notarizedDocumentUrl: string | null
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const auth = await this.assertMeetingParticipantAccess(meetingId, ctx.userId, { allowReadWhenEnded: true })
		const project = await this.tryLoadMeetingProject(documentId, meetingId, auth.enpUserId)
		if (!project) {
			return {
				signers: [],
				persistedSignerCount: 0,
				signedCount: 0,
				totalCount: 0,
				completed: false,
				plotCompletedAt: null,
				notarizedDocumentUrl: null,
			}
		}
		const plotCompletedNative = project.plotCompletedAt ?? null
		const plotDone = isValidDate(plotCompletedNative)
		const plotCompletedAt = dateToIsoOrNull(plotCompletedNative)

		const signerRows = await db
			.select()
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, project.id))
			.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt))

		const persistedSignerCount = signerRows.length

		if (persistedSignerCount === 0) {
			return {
				signers: [],
				persistedSignerCount: 0,
				signedCount: 0,
				totalCount: 0,
				completed: false,
				plotCompletedAt,
				notarizedDocumentUrl: null,
			}
		}

		const internalReq = await this.loadMeetingSignatureRequestRows(meetingId, documentId)
		const hasInternalSigningState = internalReq.length > 0
		const statusByUserId = new Map(internalReq.map(r => [r.signerUserId, r.status]))

		const principalEmails = signerRows.map(r => r.email)
		const userRowsForPrincipals =
			principalEmails.length > 0
				? await db
						.select({ id: users.id, email: users.email })
						.from(users)
						.where(inArray(users.email, principalEmails))
				: []
		const userIdByEmailLower = new Map(
			userRowsForPrincipals.map(u => [u.email.trim().toLowerCase(), u.id])
		)

		const principalSigned = (row: (typeof signerRows)[number]): boolean => {
			const signerLedgerSigned = isValidDate(row.signedAt)
			if (!hasInternalSigningState) {
				return signerLedgerSigned
			}
			const uid = userIdByEmailLower.get(row.email.trim().toLowerCase())
			const internalSigned = Boolean(uid && statusByUserId.get(uid) === "signed")
			// Prefer internal row; also trust meeting signer ledger mirror (markSigned) and DocOnChain-only paths.
			return internalSigned || signerLedgerSigned
		}

		const principalSignedAtIso = (row: (typeof signerRows)[number]): string | null => {
			if (!hasInternalSigningState) {
				return dateToIsoOrNull(row.signedAt ?? undefined)
			}
			const uid = userIdByEmailLower.get(row.email.trim().toLowerCase())
			if (uid) {
				const r = internalReq.find(x => x.signerUserId === uid && x.status === "signed")
				if (r?.signedAt) return dateToIsoOrNull(r.signedAt)
			}
			return dateToIsoOrNull(row.signedAt ?? undefined)
		}

		const firstUnsignedPrincipalIdx = signerRows.findIndex(r => !principalSigned(r))
		const principalsAllSigned = firstUnsignedPrincipalIdx === -1

		const signers: Array<{
			email: string
			displayName: string
			sequence: number
			role: "notary" | "principal" | "witness"
			signedAt: string | null
			status: "signed" | "current" | "waiting"
		}> = signerRows.map((row, idx) => {
			const signed = principalSigned(row)
			let status: "signed" | "current" | "waiting"
			if (signed) {
				status = "signed"
			} else if (!plotDone) {
				status = "waiting"
			} else if (firstUnsignedPrincipalIdx === -1) {
				status = "waiting"
			} else {
				status = idx === firstUnsignedPrincipalIdx ? "current" : "waiting"
			}
			return {
				email: row.email,
				displayName: `${row.firstName} ${row.lastName}`.trim(),
				sequence: Number.isFinite(row.sequenceOrder) ? Math.max(0, Math.floor(row.sequenceOrder)) : 0,
				role: "principal" as const,
				signedAt: signed ? principalSignedAtIso(row) : null,
				status,
			}
		})

		const [enpUser] = await db
			.select({ email: users.email, displayName: users.name })
			.from(users)
			.where(eq(users.id, auth.enpUserId))
			.limit(1)

		if (enpUser?.email) {
			const enpEmailLower = enpUser.email.trim().toLowerCase()
			const enpRowInSignerLedger = signerRows.find(r => r.email.trim().toLowerCase() === enpEmailLower)
			const notarySignedFromSignerLedger = isValidDate(enpRowInSignerLedger?.signedAt)
			const enpReq = internalReq.find(r => r.signerUserId === auth.enpUserId)
			const notarySignedInternal = enpReq?.status === "signed"
			const notarySignedFromProject = isValidDate(project.completedAt ?? undefined)
			// Match principal logic: internal row OR signer-ledger mirror (ENP may also appear as a DocOnChain signer row).
			const notarySigned = notarySignedInternal || notarySignedFromSignerLedger || notarySignedFromProject

			const enpSignedAtIso =
				notarySignedInternal && enpReq?.signedAt
					? dateToIsoOrNull(enpReq.signedAt)
					: notarySignedFromSignerLedger && enpRowInSignerLedger?.signedAt
						? dateToIsoOrNull(enpRowInSignerLedger.signedAt)
						: notarySignedFromProject && project.completedAt
							? dateToIsoOrNull(project.completedAt)
							: null

			let notaryStatus: "signed" | "current" | "waiting"
			if (notarySigned) {
				notaryStatus = "signed"
			} else if (!plotDone || !principalsAllSigned) {
				notaryStatus = "waiting"
			} else {
				notaryStatus = "current"
			}

			const enpListIdx = signers.findIndex(s => s.email.trim().toLowerCase() === enpEmailLower)
			if (enpListIdx >= 0) {
				// ENP was registered on the DocOnChain project — keep turn/status from the principal pass; relabel role only.
				signers[enpListIdx] = {
					...signers[enpListIdx]!,
					role: "notary",
				}
			} else {
				signers.push({
					email: enpUser.email,
					displayName: enpUser.displayName || "ENP",
					sequence: signers.length + 1,
					role: "notary",
					signedAt: notarySigned ? enpSignedAtIso : null,
					status: notaryStatus,
				})
			}
		}

		const signedCount = signers.filter(s => s.status === "signed").length
		const completed = signers.length > 0 && signers.every(s => s.status === "signed")

		let notarizedDocumentUrl: string | null = null
		// Notarized PDF from DocOnChain vault once every meeting signer shows signed. We intentionally do **not**
		// require `quicksign_projects.completedAt` (meeting signing project row): the UI can reach `completed` while that stamp is still null
		// (e.g. ENP mirrored on signer ledger but `markSignedForCurrentUser` did not persist the seal).
		if (completed && project.doconchainProjectUuid) {
			const dcTail =
				project.doconchainProjectUuid.length <= 16
					? project.doconchainProjectUuid
					: `…${project.doconchainProjectUuid.slice(-14)}`
			try {
				if (!project.completedAt) {
					const sealedNow = new Date()
					await db
						.update(quicksignProjects)
						.set({ completedAt: sealedNow, updatedAt: sealedNow })
						.where(eq(quicksignProjects.id, project.id))
				}
				const ownerUserIds = [...new Set([project.enpUserId, auth.enpUserId].filter(Boolean))]
				const tokenEmails: string[] = []
				for (const uid of ownerUserIds) {
					const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, uid)).limit(1)
					const em = u?.email?.trim()
					if (em && !tokenEmails.some(x => x.toLowerCase() === em.toLowerCase())) tokenEmails.push(em)
				}
				const orgFb = doconchainOrgEmailFallback()?.trim()
				if (orgFb && !tokenEmails.some(x => x.toLowerCase() === orgFb.toLowerCase())) {
					tokenEmails.push(orgFb)
				}
				const pdfBudgetMs = 4_000
				for (const tokenEmail of tokenEmails) {
					if (notarizedDocumentUrl) break
					const token = await this.dc.getAccessToken(tokenEmail, { allowMock: true })
					if (!token || token.startsWith("mock_dc_token_")) continue
					const fastUrl = await Promise.race([
						this.dc.fetchSignedPdfUrlFromProjectFast({
							token,
							projectUuid: project.doconchainProjectUuid,
						}),
						new Promise<string | undefined>(resolve => {
							setTimeout(() => resolve(undefined), pdfBudgetMs)
						}),
					])
					if (fastUrl?.trim()) {
						notarizedDocumentUrl = fastUrl.trim()
						this.log.log(
							`[listMeetingDocumentSigners] fast project PDF meetingDoc=${documentId} dc=${dcTail} hasUrl=1`,
						)
						break
					}
				}
				if (!notarizedDocumentUrl) {
					for (const tokenEmail of tokenEmails) {
						const token = await this.dc.getAccessToken(tokenEmail, { allowMock: true })
						if (!token || token.startsWith("mock_dc_token_")) continue
						const direct = await this.dc.tryFetchSealedPdfUrlFromProjectGet(
							token,
							env.DOCONCHAIN_API_URL ?? "",
							project.doconchainProjectUuid,
						)
						if (direct?.trim()) {
							notarizedDocumentUrl = direct.trim()
							this.log.log(
								`[listMeetingDocumentSigners] Document Completed URL meetingDoc=${documentId} dc=${dcTail}`,
							)
							break
						}
					}
				}
				if (!notarizedDocumentUrl) {
					for (const tokenEmail of tokenEmails) {
						const token = await this.dc.getAccessToken(tokenEmail, { allowMock: true })
						if (!token || token.startsWith("mock_dc_token_")) continue
						if (
							await this.dc.hasCompletedVaultListRowForProject(token, project.doconchainProjectUuid)
						) {
							notarizedDocumentUrl = this.meetingNotarizedPdfProxyPath(meetingId, documentId)
							this.log.log(
								`[listMeetingDocumentSigners] notarized PDF via vault proxy meetingDoc=${documentId} dc=${dcTail}`,
							)
							break
						}
					}
				}
				if (!notarizedDocumentUrl) {
					this.log.debug(
						`[listMeetingDocumentSigners] notarized PDF not ready (no Document Completed, vault row not listed yet) meetingDoc=${documentId} dc=${dcTail}`,
					)
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`PDF URL for meeting doc ${documentId}: ${msg.slice(0, 200)}`)
			}
		}

		// oRPC output validation is strict (`z.string().nullable()` rejects `undefined`). Coerce so a bad row / driver edge case never becomes HTTP 500.
		const nonNegInt = (n: number) => (Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0)
		const signersOut = signers.map(s => ({
			email: typeof s.email === "string" ? s.email : "",
			displayName: typeof s.displayName === "string" ? s.displayName : "",
			sequence: nonNegInt(Number(s.sequence)),
			role: s.role,
			signedAt: typeof s.signedAt === "string" ? s.signedAt : null,
			status: s.status,
		}))
		const urlOut =
			typeof notarizedDocumentUrl === "string" && notarizedDocumentUrl.trim() ? notarizedDocumentUrl.trim() : null
		if (completed && project.doconchainProjectUuid) {
			let urlHost = ""
			let urlPathSample = ""
			if (urlOut) {
				if (urlOut.startsWith("/")) {
					urlPathSample = urlOut.slice(0, 200)
				} else {
					try {
						const u = new URL(urlOut)
						urlHost = u.hostname
						urlPathSample = `${u.pathname}${u.search}`.slice(0, 200)
					} catch {
						urlPathSample = "(invalid-url)"
					}
				}
			}
			this.log.log(
				`[listMeetingDocumentSigners] vault resolution summary meetingDoc=${documentId} completed=${completed} notarizedDocumentUrl=${urlOut ? "present" : "null"} urlHost=${urlHost || "n/a"} urlPathSample=${urlPathSample || "n/a"} — if PDF lacks notarial seal, check Nest logs [DocOnChain notarized PDF resolved] for resolution source (project_get vs vault download).`,
			)
		}

		return {
			signers: signersOut,
			persistedSignerCount: nonNegInt(persistedSignerCount),
			signedCount: nonNegInt(signedCount),
			totalCount: nonNegInt(signersOut.length),
			completed,
			plotCompletedAt: typeof plotCompletedAt === "string" ? plotCompletedAt : null,
			notarizedDocumentUrl: urlOut,
		}
	}

	async findAll(ctx: QlegalSessionContext | null): Promise<NotarialSession[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const roomRows = await db
			.select({ room: sessionRooms, apt: appointments })
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(or(eq(appointments.clientUserId, ctx.userId), eq(appointments.enpUserId, ctx.userId)))
			.orderBy(desc(sessionRooms.createdAt))

		return this.shapeMany(roomRows.map(r => ({ ...r.room, appointment: r.apt })))
	}

	async findOne(ctx: QlegalSessionContext | null, sessionRoomId: string): Promise<NotarialSession> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({ room: sessionRooms, apt: appointments })
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)

		if (!row) throw new ORPCError("NOT_FOUND", { message: `Session ${sessionRoomId} not found` })
		this.assertAppointmentParty(ctx, row.apt)
		return (await this.shapeMany([{ ...row.room, appointment: row.apt }]))[0]!
	}

	async updateSessionStatus(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string,
		status: SessionStatus,
		notes?: string
	): Promise<NotarialSession> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({ room: sessionRooms, apt: appointments })
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)

		if (!row) throw new ORPCError("NOT_FOUND", { message: `Session ${sessionRoomId} not found` })
		if (ctx.userId !== row.apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the ENP can update session status" })
		}

		if (status === "completed" || status === "cancelled") {
			void notes
			await this.appointments.updateStatus(ctx, row.apt.id, "ended", undefined)
			return this.findOne(ctx, sessionRoomId)
		}

		const now = new Date()
		await db.update(sessionRooms).set({ updatedAt: now }).where(eq(sessionRooms.id, sessionRoomId))

		return this.findOne(ctx, sessionRoomId)
	}

	private decodeAndValidatePdf(base64: string, mimeType: string, size: number): Buffer {
		if (mimeType.toLowerCase() !== "application/pdf") {
			throw new ORPCError("BAD_REQUEST", { message: "Only PDF files are allowed" })
		}
		if (size > 10 * 1024 * 1024) {
			throw new ORPCError("BAD_REQUEST", { message: "Maximum file size is 10MB" })
		}
		const normalized = base64.includes(",") ? base64.split(",").pop() ?? "" : base64
		let buffer: Buffer
		try {
			buffer = Buffer.from(normalized, "base64")
		} catch {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid base64 file content" })
		}
		if (!buffer.length) {
			throw new ORPCError("BAD_REQUEST", { message: "Uploaded file is empty" })
		}
		if (buffer.length !== size) {
			throw new ORPCError("BAD_REQUEST", { message: "File size metadata does not match payload" })
		}
		if (!buffer.subarray(0, 4).equals(Buffer.from("%PDF"))) {
			throw new ORPCError("BAD_REQUEST", { message: "Only valid PDF files are allowed" })
		}
		return buffer
	}

	private async storeMeetingPdf(args: {
		enpUserId: string
		subOrgId: string
		filename: string
		buffer: Buffer
		mimeType: string
	}): Promise<string> {
		const tmpPath = join(tmpdir(), `meeting-upload-${randomBytes(8).toString("hex")}.pdf`)
		await fs.writeFile(tmpPath, args.buffer)
		try {
			const uploaded = await this.files.uploadMultipart({
				subOrgId: args.subOrgId,
				userId: args.enpUserId,
				file: {
					fieldname: "file",
					originalname: args.filename,
					encoding: "7bit",
					mimetype: args.mimeType,
					size: args.buffer.length,
					destination: tmpdir(),
					filename: tmpPath.split(/[\\/]/).pop() ?? "upload.pdf",
					path: tmpPath,
					buffer: Buffer.alloc(0),
					stream: undefined as never,
				},
				rawBucket: "qlegal-documents",
				rawPurpose: "appointment_attachment",
			})
			return uploaded.fileObjectId
		} finally {
			await fs.unlink(tmpPath).catch(() => undefined)
		}
	}

	private async assertMeetingParticipantAccess(
		meetingId: string,
		userId: string,
		options?: { allowReadWhenEnded?: boolean }
	): Promise<{
		appointment: typeof appointments.$inferSelect
		isEnp: boolean
		enpUserId: string
		enpSubOrgId: string
		enpEmail: string
	}> {
		const [appointment] = await db.select().from(appointments).where(eq(appointments.id, meetingId)).limit(1)
		if (!appointment) throw new ORPCError("NOT_FOUND", { message: "Meeting not found" })
		const isEnp = appointment.enpUserId === userId
		const isClient = appointment.clientUserId === userId
		if (!isEnp && !isClient) {
			throw new ORPCError("FORBIDDEN", { message: "Only meeting participants can upload documents" })
		}
		if (appointment.status === "ended" && !options?.allowReadWhenEnded) {
			throw new ORPCError("BAD_REQUEST", { message: "Meeting is locked for document updates" })
		}
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId, email: users.email })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, appointment.enpUserId))
			.limit(1)
		if (!enp) throw new ORPCError("BAD_REQUEST", { message: "Assigned ENP profile not found" })
		return {
			appointment,
			isEnp,
			enpUserId: appointment.enpUserId,
			enpSubOrgId: enp.subOrgId,
			enpEmail: enp.email,
		}
	}

	private buildMeetingDocumentStamp(enp: { firstName: string; lastName: string; email: string }): string {
		const fullName = `${enp.firstName} ${enp.lastName}`.trim()
		const stamped = fullName.toUpperCase().includes("ATTY") ? fullName : `ATTY. ${fullName}`
		return JSON.stringify({
			seal: { type: "seal", enp_name: stamped, enp_role_number: "" },
			notary_info: { type: "notary", atty_name: stamped, commission_no: "", email: enp.email, address: "", mode_of_notarization: "REN" },
		})
	}

	private async getDocoChainTokenWithRetry(
		enpEmail: string,
		options?: { allowOrgFallback?: boolean }
	): Promise<string> {
		try {
			return await this.dc.getAccessToken(enpEmail, {
				allowMock: false,
				allowOrgFallback: options?.allowOrgFallback,
			})
		} catch {
			this.dc.clearTokenCacheForEmail(enpEmail)
			return this.dc.getAccessToken(enpEmail, {
				allowMock: false,
				allowOrgFallback: options?.allowOrgFallback,
			})
		}
	}

	private async createDocoChainProjectInternal(args: {
		meetingId: string
		documentId: string
		description?: string
		notarizationType?: "ACKNOWLEDGMENT" | "AFFIRMATION" | "JURAT" | "SIGNATURE_WITNESSING"
		fees?: number
		auth: { enpUserId: string; enpSubOrgId: string; enpEmail: string; appointment: typeof appointments.$inferSelect }
	}): Promise<{
		fileObjectId: string
		documentName?: string
		notarizationType?: "ACKNOWLEDGMENT" | "AFFIRMATION" | "JURAT" | "SIGNATURE_WITNESSING"
		fees?: number
		sizeBytes?: number
		quicksignProjectId: string | null
		docoChainProjectUuid: string | null
		docoChain: { projectCreated: boolean; pendingManual: boolean }
	}> {
		const [link] = await db
			.select()
			.from(appointmentDocuments)
			.where(and(eq(appointmentDocuments.appointmentId, args.meetingId), eq(appointmentDocuments.fileObjectId, args.documentId)))
			.limit(1)
		if (!link) throw new ORPCError("NOT_FOUND", { message: "Document is not linked to this meeting" })
		const [fileRow] = await db.select().from(fileObjects).where(eq(fileObjects.id, args.documentId)).limit(1)

		const [existing] = await db
			.select()
			.from(quicksignProjects)
			.where(and(eq(quicksignProjects.enpUserId, args.auth.enpUserId), eq(quicksignProjects.documentFileObjectId, args.documentId)))
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(1)
		if (existing?.doconchainProjectUuid) {
			return {
				fileObjectId: args.documentId,
				documentName: fileRow ? fileNameFromS3Key(fileRow.s3Key) : undefined,
				notarizationType: args.notarizationType,
				fees: args.fees,
				sizeBytes: fileRow?.sizeBytes,
				quicksignProjectId: existing.id,
				docoChainProjectUuid: existing.doconchainProjectUuid,
				docoChain: { projectCreated: true, pendingManual: false },
			}
		}

		const now = new Date()
		const [row] = existing
			? [existing]
			: await db
					.insert(quicksignProjects)
					.values({
						enpUserId: args.auth.enpUserId,
						documentFileObjectId: args.documentId,
						title: args.notarizationType ? `${args.notarizationType} - ${args.meetingId.slice(0, 8)}` : `Meeting ${args.meetingId.slice(0, 8)} document`,
						description: `${args.description ?? ""}${args.fees ? `\nFees: PHP ${args.fees}` : ""}`.trim() || null,
						status: "draft",
						appointmentId: null,
						expiresAt: new Date(now.getTime() + 14 * 86400000),
						createdAt: now,
						updatedAt: now,
					})
					.returning()

		const [enp] = await db
			.select({ firstName: enpProfiles.firstName, lastName: enpProfiles.lastName, email: users.email })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, args.auth.enpUserId))
			.limit(1)
		if (!enp) throw new ORPCError("BAD_REQUEST", { message: "ENP profile missing" })

		const { stream } = await this.files.openDownloadStream(args.documentId, [args.auth.enpSubOrgId])
		const chunks: Buffer[] = []
		for await (const chunk of stream) {
			chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string))
		}
		const pdf = Buffer.concat(chunks)
		const documentStampJson = this.buildMeetingDocumentStamp(enp)

		try {
			// Ensure DocOnChain project creator is the ENP (no org/service-account fallback) so vault ACLs match later reads.
			const token = await this.getDocoChainTokenWithRetry(args.auth.enpEmail, { allowOrgFallback: false })
			if (env.DOCONCHAIN_LOG_SENSITIVE === "true") {
				this.log.warn(`DC TOKEN (sensitive) meeting.createProject email=${args.auth.enpEmail} token=${token}`)
			}
			const { uuid } = await this.dc.createProjectFromPdf({
				token,
				pdf,
				filename: doconchainMeetingPdfFilename(fileRow),
				documentStampJson,
				allowMock: false,
			})
			if (env.DOCONCHAIN_LOG_SENSITIVE === "true") {
				this.log.warn(`DC PROJECT (sensitive) meeting.createProject uuid=${uuid} email=${args.auth.enpEmail}`)
			} else {
				this.log.debug(`DC project created meeting uuid=…${uuid.slice(-12)} email=${args.auth.enpEmail}`)
			}
			await db
				.update(quicksignProjects)
				.set({
					doconchainProjectUuid: uuid,
					status: "pending_signatures",
					updatedAt: new Date(),
				})
				.where(eq(quicksignProjects.id, row!.id))
			return {
				fileObjectId: args.documentId,
				documentName: fileRow ? fileNameFromS3Key(fileRow.s3Key) : undefined,
				notarizationType: args.notarizationType,
				fees: args.fees,
				sizeBytes: fileRow?.sizeBytes,
				quicksignProjectId: row!.id,
				docoChainProjectUuid: uuid,
				docoChain: { projectCreated: true, pendingManual: false },
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : "Could not create Doconchain project"
			throw new ORPCError("BAD_REQUEST", { message: msg })
		}
	}

	/** After plotting: one pending row per meeting signer (with user id) + ENP. */
	private async seedMeetingSignatureRequestsAfterPlot(args: {
		meetingId: string
		documentFileObjectId: string
		projectId: string
		enpUserId: string
	}): Promise<void> {
		const signerRows = await db
			.select()
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, args.projectId))
			.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt))

		const signerUserIds = new Set<string>()
		for (const s of signerRows) {
			const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, s.email)).limit(1)
			if (u) signerUserIds.add(u.id)
		}
		signerUserIds.add(args.enpUserId)

		const now = new Date()
		const rows = [...signerUserIds].map(signerUserId => ({
			appointmentId: args.meetingId,
			documentFileObjectId: args.documentFileObjectId,
			signerUserId,
			status: "pending" as const,
			createdAt: now,
			updatedAt: now,
		}))

		if (rows.length === 0) return

		try {
			await db
				.insert(meetingSignatureRequests)
				.values(rows)
				.onConflictDoNothing({
					target: [
						meetingSignatureRequests.appointmentId,
						meetingSignatureRequests.documentFileObjectId,
						meetingSignatureRequests.signerUserId,
					],
				})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`seedMeetingSignatureRequestsAfterPlot insert failed: ${msg.slice(0, 240)}`)
		}
	}

	/** Rows from meeting_signature_requests, or [] if the table is missing / query fails (run migrations). */
	private async loadMeetingSignatureRequestRows(
		meetingId: string,
		documentFileObjectId: string
	): Promise<(typeof meetingSignatureRequests.$inferSelect)[]> {
		try {
			return await db
				.select()
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, meetingId),
						eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId)
					)
				)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			const hint =
				/does not exist|relation/i.test(msg) ? " Run `pnpm db:migrate` (or `pnpm db:push`) so `meeting_signature_requests` exists." : ""
			this.log.warn(`meeting_signature_requests read failed:${hint} ${msg.slice(0, 520)}`)
			return []
		}
	}

	/** Allows sign links only for the current signer in sequence (after plotting), then the ENP. */
	private async assertMeetingDocumentTurnForSignLink(
		callerUserId: string,
		normalizedSignerEmail: string,
		meetingId: string,
		documentId: string,
		appointmentEnpUserId: string,
		project: typeof quicksignProjects.$inferSelect
	): Promise<void> {
		if (!project.plotCompletedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Plotting must be completed before DocOnChain signing links are issued.",
			})
		}
		const signerRows = await db
			.select()
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, project.id))
			.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt))
		if (signerRows.length === 0) {
			throw new ORPCError("BAD_REQUEST", { message: "No signers registered for this document" })
		}

		const internalReq = await this.loadMeetingSignatureRequestRows(meetingId, documentId)

		if (internalReq.length > 0) {
			const statusByUserId = new Map(internalReq.map(r => [r.signerUserId, r.status]))
			if (statusByUserId.get(callerUserId) === "signed") {
				throw new ORPCError("BAD_REQUEST", { message: "This signer has already signed this document" })
			}

			const principalEmails = signerRows.map(r => r.email)
			const userRows =
				principalEmails.length > 0
					? await db
							.select({ id: users.id, email: users.email })
							.from(users)
							.where(inArray(users.email, principalEmails))
					: []
			const userIdByEmailLower = new Map(
				userRows.map(u => [u.email.trim().toLowerCase(), u.id])
			)

			for (const srow of signerRows) {
				const uid = userIdByEmailLower.get(srow.email.trim().toLowerCase())
				const internalSigned = uid != null && statusByUserId.get(uid) === "signed"
				const rowSigned = internalSigned || Boolean(srow.signedAt)
				if (!rowSigned) {
					const isTheirTurn =
						uid != null
							? uid === callerUserId
							: srow.email.trim().toLowerCase() === normalizedSignerEmail
					if (!isTheirTurn) {
						throw new ORPCError("FORBIDDEN", {
							message: "It is not your turn to sign yet. Wait for earlier signers in the order.",
						})
					}
					return
				}
			}

			if (callerUserId !== appointmentEnpUserId) {
				throw new ORPCError("FORBIDDEN", {
					message: "It is not your turn to sign yet. Wait for earlier signers in the order.",
				})
			}
			return
		}

		const signedPrincipal = signerRows.find(
			row => row.email.trim().toLowerCase() === normalizedSignerEmail && row.signedAt
		)
		if (signedPrincipal) {
			throw new ORPCError("BAD_REQUEST", { message: "This signer has already signed this document" })
		}

		const firstUnsignedIdx = signerRows.findIndex(row => !row.signedAt)
		if (firstUnsignedIdx !== -1) {
			const currentEmail = signerRows[firstUnsignedIdx]!.email.trim().toLowerCase()
			if (currentEmail !== normalizedSignerEmail) {
				throw new ORPCError("FORBIDDEN", {
					message: "It is not your turn to sign yet. Wait for earlier signers in the order.",
				})
			}
			return
		}

		const [enp] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, appointmentEnpUserId))
			.limit(1)
		const enpEmail = enp?.email?.trim().toLowerCase()
		if (enpEmail !== normalizedSignerEmail) {
			throw new ORPCError("FORBIDDEN", {
				message: "It is not your turn to sign yet. Wait for earlier signers in the order.",
			})
		}
	}

	private async tryLoadMeetingProject(
		documentId: string,
		meetingId: string,
		enpUserId: string
	): Promise<typeof quicksignProjects.$inferSelect | null> {
		const [link] = await db
			.select()
			.from(appointmentDocuments)
			.where(and(eq(appointmentDocuments.appointmentId, meetingId), eq(appointmentDocuments.fileObjectId, documentId)))
			.limit(1)
		if (!link) return null
		const [project] = await db
			.select()
			.from(quicksignProjects)
			.where(and(eq(quicksignProjects.enpUserId, enpUserId), eq(quicksignProjects.documentFileObjectId, documentId)))
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(1)
		return project ?? null
	}

	private async loadMeetingProject(documentId: string, meetingId: string, enpUserId: string) {
		const [link] = await db
			.select()
			.from(appointmentDocuments)
			.where(and(eq(appointmentDocuments.appointmentId, meetingId), eq(appointmentDocuments.fileObjectId, documentId)))
			.limit(1)
		if (!link) throw new ORPCError("NOT_FOUND", { message: "Document not found in this meeting" })
		const project = await this.tryLoadMeetingProject(documentId, meetingId, enpUserId)
		if (!project) throw new ORPCError("NOT_FOUND", { message: "Doconchain project not found for document" })
		return project
	}

	private async mintJoinPayload(userId: string, lobby: Extract<LobbyCheckResult, { kind: "ok" }>): Promise<JoinTokenPayload> {
		const ws = this.livekit.livekitWsUrl()
		if (!ws) {
			throw new ORPCError("SERVICE_UNAVAILABLE", { message: "LiveKit is not configured on the server" })
		}

		let token: string
		try {
			token = await this.livekit.mintParticipantToken({
				roomName: lobby.livekitRoomName,
				identity: userId,
				displayName: lobby.displayName,
				role: lobby.participantRole,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : "LiveKit token error"
			throw new ORPCError("SERVICE_UNAVAILABLE", { message: msg })
		}

		return {
			token,
			livekitUrl: ws,
			livekitRoomName: lobby.livekitRoomName,
			sessionRoomId: lobby.sessionRoomId,
			participantRole: lobby.participantRole,
			displayName: lobby.displayName,
		}
	}

	private async verifyGuestInvite(
		room: typeof sessionRooms.$inferSelect,
		plaintext: string
	): Promise<"ok" | "invalid" | "expired"> {
		const hash = sha256Hex(plaintext)
		const stored = room.guestInviteTokenHash
		const exp = room.guestInviteExpiresAt
		if (!stored || !exp) return "invalid"
		if (exp.getTime() < Date.now()) return "expired"
		const a = Buffer.from(stored, "hex")
		const b = Buffer.from(hash, "hex")
		if (a.length !== b.length || !timingSafeEqual(a, b)) return "invalid"
		return "ok"
	}

	private async hasGoogleAccount(userId: string): Promise<boolean> {
		const [row] = await db
			.select({ id: accounts.userId })
			.from(accounts)
			.where(and(eq(accounts.userId, userId), eq(accounts.providerId, "google")))
			.limit(1)
		return !!row
	}

	private async hasSuccessfulHyperverge(userId: string): Promise<boolean> {
		const [row] = await db
			.select({ id: hypervergeTransactions.id })
			.from(hypervergeTransactions)
			.where(and(eq(hypervergeTransactions.userId, userId), eq(hypervergeTransactions.status, "success")))
			.orderBy(desc(hypervergeTransactions.createdAt))
			.limit(1)
		return !!row
	}

	private async assertIdentityOk(
		userId: string,
		role: "enp" | "client"
	): Promise<{ ok: true } | { ok: false; detail: string }> {
		if (env.NODE_ENV === "development" && env.SESSION_DEV_RELAX_IDENTITY === "true") {
			return { ok: true }
		}
		if (env.NODE_ENV === "development" && env.SESSION_DEV_RELAX_CLIENT_HYPERVERGE === "true" && role === "client") {
			return { ok: true }
		}
		if (role === "enp") {
			const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
			if (!enp) return { ok: false, detail: "ENP profile is required." }
			if (enp.identityStatus !== "verified") {
				return {
					ok: false,
					detail: "Complete HyperVerge liveness verification before joining the meeting.",
				}
			}
			return { ok: true }
		}

		const [client] = await db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1)
		if (!client) return { ok: false, detail: "Client profile is required." }
		if (client.identityStatus !== "verified") {
			return {
				ok: false,
				detail: "Complete HyperVerge liveness verification before joining the meeting.",
			}
		}
		return { ok: true }
	}

	private assertAppointmentParty(ctx: QlegalSessionContext, apt: typeof appointments.$inferSelect) {
		const ok = ctx.userId === apt.clientUserId || ctx.userId === apt.enpUserId
		if (!ok) throw new ORPCError("FORBIDDEN", { message: "You cannot access this session" })
	}

	private async assertSessionChatAccess(ctx: QlegalSessionContext | null, sessionRoomId: string) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({ room: sessionRooms, apt: appointments })
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)

		if (!row) throw new ORPCError("NOT_FOUND", { message: "Session room not found" })
		if (row.apt.status !== "in_session") {
			throw new ORPCError("FORBIDDEN", { message: "Chat is only available during an active session" })
		}

		const isParty = ctx.userId === row.apt.clientUserId || ctx.userId === row.apt.enpUserId
		if (isParty) return

		const [guest] = await db
			.select({ one: sessionRoomGuests.userId })
			.from(sessionRoomGuests)
			.where(and(eq(sessionRoomGuests.sessionRoomId, sessionRoomId), eq(sessionRoomGuests.userId, ctx.userId)))
			.limit(1)

		if (!guest) throw new ORPCError("FORBIDDEN", { message: "You cannot access this session chat" })
	}

	private async loadDisplayName(userId: string): Promise<string> {
		const map = await this.loadDisplayNames([userId])
		return map.get(userId) ?? "Participant"
	}

	private async loadDisplayNames(userIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
		if (!userIds.length) return map

		const [cRows, eRows, uRows] = await Promise.all([
			db
				.select({
					userId: clientProfiles.userId,
					firstName: clientProfiles.firstName,
					lastName: clientProfiles.lastName,
				})
				.from(clientProfiles)
				.where(inArray(clientProfiles.userId, userIds)),
			db
				.select({
					userId: enpProfiles.userId,
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, userIds)),
			db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds)),
		])

		for (const c of cRows) {
			map.set(c.userId, `${c.firstName} ${c.lastName}`.trim())
		}
		for (const e of eRows) {
			const parts = [e.prefix, e.firstName, e.lastName, e.suffix].filter(Boolean)
			map.set(e.userId, parts.join(" ").trim() || "ENP")
		}
		for (const u of uRows) {
			if (!map.has(u.id) && u.name) map.set(u.id, u.name)
		}
		for (const id of userIds) {
			if (!map.has(id)) map.set(id, "User")
		}
		return map
	}

	private async shapeMany(
		rows: Array<{ appointment: typeof appointments.$inferSelect } & typeof sessionRooms.$inferSelect>
	): Promise<NotarialSession[]> {
		if (!rows.length) return []

		const appointmentIds = rows.map(r => r.appointmentId)
		const docRows =
			appointmentIds.length === 0
				? []
				: await db
						.select({
							appointmentId: appointmentDocuments.appointmentId,
							fileObjectId: appointmentDocuments.fileObjectId,
						})
						.from(appointmentDocuments)
						.where(inArray(appointmentDocuments.appointmentId, appointmentIds))

		const docMap = new Map<string, string[]>()
		for (const d of docRows) {
			const list = docMap.get(d.appointmentId) ?? []
			list.push(d.fileObjectId)
			docMap.set(d.appointmentId, list)
		}

		const clientIds = [...new Set(rows.map(r => r.appointment.clientUserId))]
		const clientNames = await this.loadDisplayNames(clientIds)

		return rows.map(r => {
			const apt = r.appointment
			const status = mapSessionStatus(r, apt.status)
			return {
				id: r.id,
				appointmentId: apt.id,
				livekitRoomName: r.livekitRoomName,
				enpId: apt.enpUserId,
				clientId: apt.clientUserId,
				clientName: clientNames.get(apt.clientUserId) ?? "Client",
				status,
				startedAt: r.startedAt.toISOString(),
				endedAt: r.endedAt ? r.endedAt.toISOString() : null,
				recordingUrl: null,
				documentIds: docMap.get(apt.id) ?? [],
				notes: null,
				createdAt: r.createdAt,
				updatedAt: r.updatedAt,
			}
		})
	}
}
