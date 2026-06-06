import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm"

import type {
	ApproveDocumentReviewRequest,
	ApproveDocumentReviewRequestResponse,
	CreateDocumentReviewRequest,
	DocumentReviewRequest,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	documentReviewRequestDocumentTypes,
	documentReviewRequestFiles,
	documentReviewRequests,
	enpProfiles,
	fileObjects,
	users,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { dateToIsoOrEpoch, dateToIsoOrNull } from "@/utils/safe-timestamp"

import { assertEnpCommissionAllowsNotarialActs } from "../auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "../auth-profile/lib/assert-government-id-allows-notarial-acts"
import { assertProfileKycVerified } from "../auth-profile/lib/assert-profile-kyc-verified"
import { EnpDocumentTypesService } from "../enp-document-types/enp-document-types.service"
import { EventsService } from "../events/events.service"

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const trimmed = name.trim()
	const parts = trimmed.split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "ENP"
}

@Injectable()
export class DocumentReviewRequestsService {
	private readonly log = new Logger(DocumentReviewRequestsService.name)

	constructor(
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly events: EventsService,
		private readonly enpDocTypes: EnpDocumentTypesService
	) {}

	async list(ctx: QlegalSessionContext | null): Promise<DocumentReviewRequest[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const rows = await db
			.select()
			.from(documentReviewRequests)
			.where(
				or(
					eq(documentReviewRequests.clientUserId, ctx.userId),
					eq(documentReviewRequests.enpUserId, ctx.userId)
				)
			)
			.orderBy(desc(documentReviewRequests.createdAt))

		return this.shapeMany(rows)
	}

	async getOne(ctx: QlegalSessionContext | null, id: string): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })

		this.assertAccess(ctx, row)
		return (await this.shapeMany([row]))[0]!
	}

	async create(
		ctx: QlegalSessionContext | null,
		input: CreateDocumentReviewRequest
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		// Bootstrap a client profile if missing (mirrors appointments.create logic)
		let canSendAsClient = ctx.role === "client"
		if (!canSendAsClient) {
			const [existingClient] = await db
				.select({ userId: clientProfiles.userId })
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, ctx.userId))
				.limit(1)
			canSendAsClient = Boolean(existingClient)
		}
		if (!canSendAsClient && ctx.role === "none") {
			const [user] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, ctx.userId))
				.limit(1)
			if (user) {
				const { firstName, lastName } = splitDisplayName(user.name ?? "")
				await db
					.insert(clientProfiles)
					.values({ userId: ctx.userId, firstName, lastName, updatedAt: new Date() })
					.onConflictDoNothing({ target: clientProfiles.userId })
				canSendAsClient = true
			}
		}
		if (!canSendAsClient) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only clients can send document review requests",
			})
		}

		const kyc = await assertProfileKycVerified(ctx.userId, "client", "booking")
		if (!kyc.ok) {
			throw new ORPCError("FORBIDDEN", { message: kyc.detail })
		}
		const clientGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
		if (!clientGovId.ok) {
			throw new ORPCError("FORBIDDEN", { message: clientGovId.detail })
		}

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, input.enpId))
			.limit(1)
		if (!enp || enp.certificateStatus !== "certified") {
			throw new ORPCError("NOT_FOUND", { message: "ENP not found or not certified" })
		}

		const selectedDocTypes = await this.enpDocTypes.resolveAndValidateSelection({
			enpId: input.enpId,
			documentTypeIds: input.documentTypeIds,
		})

		await this.assertClientUploadFiles(ctx.userId, input.fileObjectIds)

		const proposedSlots = (input.proposedSlots ?? []).map(iso => {
			const d = new Date(iso)
			if (Number.isNaN(d.getTime())) {
				throw new ORPCError("BAD_REQUEST", { message: `Invalid proposed slot timestamp: ${iso}` })
			}
			return d.toISOString()
		})

		const now = new Date()
		const [inserted] = await db
			.insert(documentReviewRequests)
			.values({
				clientUserId: ctx.userId,
				enpUserId: input.enpId,
				title: input.title.trim(),
				note: input.note?.trim() || null,
				notarizationType: input.notarizationType ?? null,
				sessionMode: input.sessionMode,
				status: "pending",
				proposedSlots,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!inserted) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Create failed" })
		}

		const fileRows = input.fileObjectIds.map(fid => ({
			reviewRequestId: inserted.id,
			fileObjectId: fid,
			createdAt: now,
		}))
		await db.insert(documentReviewRequestFiles).values(fileRows)

		await db.insert(documentReviewRequestDocumentTypes).values(
			selectedDocTypes.map(t => ({
				reviewRequestId: inserted.id,
				enpDocumentTypeId: t.id,
				pricePhpSnapshot: Math.floor(t.pricePhp),
				createdAt: now,
			}))
		)

		this.events.emitToUser(input.enpId, "document-review:pending", {
			reviewRequestId: inserted.id,
			clientId: ctx.userId,
		})

		return (await this.shapeMany([inserted]))[0]!
	}

	async approve(
		ctx: QlegalSessionContext | null,
		input: ApproveDocumentReviewRequest
	): Promise<ApproveDocumentReviewRequestResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can approve this request",
			})
		}
		if (row.status !== "pending") {
			throw new ORPCError("BAD_REQUEST", { message: "Only pending requests can be approved" })
		}

		const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
		if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
		const enpGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
		if (!enpGovId.ok) throw new ORPCError("FORBIDDEN", { message: enpGovId.detail })
		const enpCommission = await assertEnpCommissionAllowsNotarialActs(ctx.userId)
		if (!enpCommission.ok) throw new ORPCError("FORBIDDEN", { message: enpCommission.detail })

		const scheduledAt = new Date(input.scheduledAt)
		if (Number.isNaN(scheduledAt.getTime())) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid scheduledAt timestamp" })
		}

		// Get attached files so we can mirror them onto the appointment
		const fileLinks = await db
			.select({ fileObjectId: documentReviewRequestFiles.fileObjectId })
			.from(documentReviewRequestFiles)
			.where(eq(documentReviewRequestFiles.reviewRequestId, row.id))

		const now = new Date()
		const [createdAppt] = await db
			.insert(appointments)
			.values({
				clientUserId: row.clientUserId,
				enpUserId: row.enpUserId,
				title: row.title,
				description: row.note,
				status: "confirmed",
				kind: "standard",
				scheduledAt,
				durationMinutes: input.durationMinutes,
				location: input.location ?? null,
				meetingUrl: input.meetingUrl ?? null,
				notes: input.notes ?? null,
				notarizationType: input.notarizationType,
				sessionMode: input.sessionMode,
				confirmedAt: now,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!createdAppt) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Appointment create failed" })
		}

		if (fileLinks.length) {
			await db.insert(appointmentDocuments).values(
				fileLinks.map(f => ({
					appointmentId: createdAppt.id,
					fileObjectId: f.fileObjectId,
					createdAt: now,
				}))
			)
		}

		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: "approved",
				approvedAppointmentId: createdAppt.id,
				respondedAt: now,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()

		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update review request" })
		}

		// Notify the client in real-time and via email
		this.events.emitToUser(row.clientUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "approved",
			appointmentId: createdAppt.id,
		})

		const [clientUser] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, row.clientUserId))
			.limit(1)
		const enpName = await this.loadDisplayName(row.enpUserId)
		if (clientUser?.email) {
			try {
				await this.email.sendTransactional(clientUser.email, "appointment_confirmed", {
					appointmentTitle: row.title,
					scheduledAt: scheduledAt.toISOString(),
					enpName,
					declineReason: "",
				})
			} catch (e) {
				this.log.warn(
					`approval email failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 280)
				)
			}
		}

		const shapedReview = (await this.shapeMany([updated]))[0]!

		return {
			reviewRequest: shapedReview,
			appointment: {
				id: createdAppt.id,
				clientId: createdAppt.clientUserId,
				clientName: await this.loadDisplayName(createdAppt.clientUserId),
				enpId: createdAppt.enpUserId,
				enpName,
				title: createdAppt.title,
				description: createdAppt.description,
				status: createdAppt.status,
				scheduledAt: createdAppt.scheduledAt.toISOString(),
				durationMinutes: createdAppt.durationMinutes,
				location: createdAppt.location,
				isVirtual: createdAppt.sessionMode === "remote",
				meetingUrl: createdAppt.meetingUrl,
				notes: createdAppt.notes,
				notarizationType: createdAppt.notarizationType,
				sessionMode: createdAppt.sessionMode,
				kind: createdAppt.kind,
				declineReason: createdAppt.declineReason,
				documentsCount: fileLinks.length,
				canStart: false,
				canRejoin: false,
				enbSigningStatus: createdAppt.enbSigningStatus,
				enbSigningStartedAt: createdAppt.enbSigningStartedAt?.toISOString() ?? null,
				enbSigningCompletedAt: createdAppt.enbSigningCompletedAt?.toISOString() ?? null,
				createdAt: createdAppt.createdAt,
				updatedAt: createdAppt.updatedAt,
			},
		}
	}

	async reject(
		ctx: QlegalSessionContext | null,
		id: string,
		rejectionReason: string
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can reject this request",
			})
		}
		if (row.status !== "pending") {
			throw new ORPCError("BAD_REQUEST", { message: "Only pending requests can be rejected" })
		}

		const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
		if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })

		const now = new Date()
		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: "rejected",
				rejectionReason: rejectionReason.trim(),
				respondedAt: now,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, id))
			.returning()

		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update review request" })
		}

		this.events.emitToUser(row.clientUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "rejected",
		})

		const [clientUser] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, row.clientUserId))
			.limit(1)
		const enpName = await this.loadDisplayName(row.enpUserId)
		if (clientUser?.email) {
			try {
				await this.email.sendTransactional(clientUser.email, "appointment_declined", {
					appointmentTitle: row.title,
					scheduledAt: new Date().toISOString(),
					enpName,
					declineReason: rejectionReason.trim(),
				})
			} catch (e) {
				this.log.warn(
					`rejection email failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 280)
				)
			}
		}

		return (await this.shapeMany([updated]))[0]!
	}

	async cancel(ctx: QlegalSessionContext | null, id: string): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })
		if (row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can cancel this request" })
		}
		if (row.status !== "pending") {
			throw new ORPCError("BAD_REQUEST", { message: "Only pending requests can be cancelled" })
		}

		const now = new Date()
		const [updated] = await db
			.update(documentReviewRequests)
			.set({ status: "cancelled", respondedAt: now, updatedAt: now })
			.where(eq(documentReviewRequests.id, id))
			.returning()

		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to cancel review request" })
		}

		this.events.emitToUser(row.enpUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "cancelled",
		})

		return (await this.shapeMany([updated]))[0]!
	}

	private assertAccess(
		ctx: QlegalSessionContext,
		row: typeof documentReviewRequests.$inferSelect
	): void {
		const ok = ctx.userId === row.clientUserId || ctx.userId === row.enpUserId
		if (!ok) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot access this review request" })
		}
	}

	private async assertClientUploadFiles(clientUserId: string, fileIds: string[]): Promise<void> {
		const rows = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					inArray(fileObjects.id, fileIds),
					eq(fileObjects.ownerUserId, clientUserId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
		if (rows.length !== fileIds.length) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"One or more files are missing, not owned by you, or not marked as appointment attachments",
			})
		}
	}

	private async loadDisplayName(userId: string): Promise<string> {
		const names = await this.loadDisplayNames([userId])
		return names.get(userId) ?? "User"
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
			map.set(e.userId, formatEnpName(e))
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
		rows: (typeof documentReviewRequests.$inferSelect)[]
	): Promise<DocumentReviewRequest[]> {
		if (!rows.length) return []

		const userIds = [...new Set(rows.flatMap(r => [r.clientUserId, r.enpUserId]))]
		const names = await this.loadDisplayNames(userIds)

		const requestIds = rows.map(r => r.id)
		const fileRows = requestIds.length
			? await db
					.select({
						reviewRequestId: documentReviewRequestFiles.reviewRequestId,
						fileObjectId: documentReviewRequestFiles.fileObjectId,
						displayName: documentReviewRequestFiles.displayName,
						mime: fileObjects.mime,
						sizeBytes: fileObjects.sizeBytes,
						createdAt: documentReviewRequestFiles.createdAt,
					})
					.from(documentReviewRequestFiles)
					.innerJoin(fileObjects, eq(fileObjects.id, documentReviewRequestFiles.fileObjectId))
					.where(inArray(documentReviewRequestFiles.reviewRequestId, requestIds))
			: []

		const filesByRequest = new Map<string, DocumentReviewRequest["files"]>()
		for (const f of fileRows) {
			const arr = filesByRequest.get(f.reviewRequestId) ?? []
			const sizeBytesNum =
				typeof f.sizeBytes === "number" && Number.isFinite(f.sizeBytes) && f.sizeBytes >= 0
					? Math.floor(f.sizeBytes)
					: 0
			arr.push({
				fileObjectId: f.fileObjectId,
				displayName: f.displayName ?? null,
				mimeType: f.mime ?? "application/octet-stream",
				sizeBytes: sizeBytesNum,
				createdAt: dateToIsoOrEpoch(f.createdAt),
			})
			filesByRequest.set(f.reviewRequestId, arr)
		}

		return rows.map(row => ({
			id: row.id,
			clientId: row.clientUserId,
			clientName: names.get(row.clientUserId) ?? "Client",
			enpId: row.enpUserId,
			enpName: names.get(row.enpUserId) ?? "ENP",
			title: row.title,
			note: row.note,
			notarizationType: row.notarizationType,
			sessionMode: row.sessionMode,
			status: row.status,
			proposedSlots: Array.isArray(row.proposedSlots) ? row.proposedSlots : [],
			rejectionReason: row.rejectionReason,
			approvedAppointmentId: row.approvedAppointmentId,
			respondedAt: dateToIsoOrNull(row.respondedAt),
			files: filesByRequest.get(row.id) ?? [],
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}))
	}
}
