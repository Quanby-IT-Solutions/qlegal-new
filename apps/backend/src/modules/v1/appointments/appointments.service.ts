import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import type { Readable } from "node:stream"

import { Inject, Injectable, Logger, forwardRef } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, ilike, inArray, isNull, lte, or, sql } from "drizzle-orm"

import type {
	Appointment,
	AppointmentAttachment,
	CreateAppointment,
	DirectorySearchInput,
	NotaryDirectoryEntry,
	ResolvedBookingInvite,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	enpProfiles,
	fileObjects,
	quicksignProjects,
	users,
} from "@repo/db/schema"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { buildDoconchainStampJsonFromEnpRow } from "@/utils/build-doconchain-document-stamp"
import { dateToIsoOrEpoch } from "@/utils/safe-timestamp"

import { assertProfileKycVerified } from "../auth-profile/lib/assert-profile-kyc-verified"
import { FilesService } from "../files/files.service"
import { EventsService } from "../events/events.service"
import { RegistryService } from "../registry/registry.service"
import type { SessionsService } from "../sessions/sessions.service"
// Lazy require to break the circular value dependency between
// AppointmentsService and SessionsService at module evaluation time.
// The forwardRef closure runs at DI-resolution time, after both
// modules have finished loading.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const getSessionsService = () => require("../sessions/sessions.service").SessionsService as typeof SessionsService

function sha256Hex(value: string): string {
	return createHash("sha256").update(value, "utf8").digest("hex")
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

function computeCanStart(args: {
	status: (typeof appointments.$inferSelect)["status"]
	scheduledAt: Date
	durationMinutes: number
	now: Date
	leadMinutes: number
}): boolean {
	if (args.status !== "confirmed") return false
	const startMs = args.scheduledAt.getTime() - args.leadMinutes * 60_000
	const endMs = args.scheduledAt.getTime() + args.durationMinutes * 60_000
	const t = args.now.getTime()
	return t >= startMs && t < endMs
}

function computeCanRejoin(status: (typeof appointments.$inferSelect)["status"]): boolean {
	return status === "in_session"
}

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const trimmed = name.trim()
	const parts = trimmed.split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function fileNameFromS3Key(key: string): string {
	const parts = key.split("/")
	return parts[parts.length - 1] ?? key
}

async function readableToBuffer(stream: Readable): Promise<Buffer> {
	const chunks: Buffer[] = []
	for await (const chunk of stream) {
		chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string))
	}
	return Buffer.concat(chunks)
}

function pdfFilenameForDoconchain(name: string): string {
	const base = name.trim() || "document"
	return base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`
}

@Injectable()
export class AppointmentsService {
	private readonly log = new Logger(AppointmentsService.name)

	constructor(
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly events: EventsService,
		private readonly registry: RegistryService,
		private readonly files: FilesService,
		private readonly dc: DoconchainAdapterService,
		@Inject(forwardRef(() => getSessionsService()))
		private readonly sessions: SessionsService
	) {}

	/** Populate notarial registry from DocOnChain project details (end session only). */
	private populateNotarialRegistryOnMeetingEnd(
		appointmentId: string,
		enpUserId: string,
		meetingEndedAt: Date
	): void {
		const run = async (label: string) => {
			try {
				const { created, skipped } = await this.registry.syncActsFromEndedMeeting({
					appointmentId,
					enpUserId,
					meetingEndedAt,
				})
				if (created > 0) {
					this.log.log(
						`Registry populate (${label}): ${created} act(s) for meeting ${appointmentId} (${skipped} skipped)`
					)
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Registry populate (${label}) after meeting ${appointmentId}: ${msg.slice(0, 400)}`)
			}
		}

		void run("immediate")
		// DocOnChain may flip project to COMPLETED seconds after the last signature.
		void (async () => {
			await new Promise(resolve => setTimeout(resolve, 15_000))
			await run("+15s")
		})()
	}

	async searchDirectory(input: DirectorySearchInput): Promise<NotaryDirectoryEntry[]> {
		const conditions = [
			eq(enpProfiles.certificateStatus, "certified"),
			isNull(users.deletedAt),
		] as const

		const extra: ReturnType<typeof and>[] = []
		if (input.city?.trim()) {
			extra.push(ilike(enpProfiles.cityProvince, `%${input.city.trim()}%`))
		}
		if (input.maxBaseFee !== undefined) {
			extra.push(lte(enpProfiles.directoryBaseFeePhp, input.maxBaseFee))
		}
		if (input.notarizationType) {
			const t = input.notarizationType.replace(/'/g, "''")
			extra.push(
				sql.raw(
					`(cardinality(enp_profiles.directory_specializations) = 0 OR enp_profiles.directory_specializations @> ARRAY['${t}']::text[])`
				)
			)
		}
		if (input.sessionMode) {
			const m = input.sessionMode.replace(/'/g, "''")
			extra.push(
				sql.raw(`(enp_profiles.directory_offered_modes @> ARRAY['${m}']::text[])`)
			)
		}

		const whereClause = extra.length ? and(...conditions, ...extra) : and(...conditions)

		const rows = await db
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				email: users.email,
				cityProvince: enpProfiles.cityProvince,
				specializations: enpProfiles.directorySpecializations,
				baseFee: enpProfiles.directoryBaseFeePhp,
				modes: enpProfiles.directoryOfferedModes,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(whereClause)

		return rows.map(r => {
			const [city, province = ""] = splitCityProvince(r.cityProvince)
			return {
				id: r.userId,
				firstName: r.firstName,
				lastName: r.lastName,
				email: r.email,
				city,
				province,
				specializations: (r.specializations ?? []) as NotaryDirectoryEntry["specializations"],
				baseFee: r.baseFee,
				availableModes: (r.modes ?? []) as NotaryDirectoryEntry["availableModes"],
				rating: 4.9,
				reviewCount: 0,
			}
		})
	}

	async resolveBookingInvite(token: string): Promise<ResolvedBookingInvite> {
		const hash = sha256Hex(token)
		const [row] = await db
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				email: users.email,
				cityProvince: enpProfiles.cityProvince,
				expiresAt: enpProfiles.bookingInviteExpiresAt,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(
				and(
					eq(enpProfiles.bookingInviteTokenHash, hash),
					eq(enpProfiles.certificateStatus, "certified"),
					isNull(users.deletedAt)
				)
			)
			.limit(1)

		if (!row?.expiresAt || row.expiresAt.getTime() < Date.now()) {
			throw new ORPCError("NOT_FOUND", { message: "Invalid or expired invite" })
		}

		const [city, province = ""] = splitCityProvince(row.cityProvince)
		return {
			enpId: row.userId,
			firstName: row.firstName,
			lastName: row.lastName,
			email: row.email,
			city,
			province,
		}
	}

	async rotateBookingInvite(ctx: QlegalSessionContext): Promise<{ token: string; expiresAt: string }> {
		if (ctx.role !== "enp") {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can create booking invite links" })
		}
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, ctx.userId)).limit(1)
		if (!enp) throw new ORPCError("FORBIDDEN", { message: "ENP profile required" })

		const token = randomBytes(24).toString("base64url")
		const hash = sha256Hex(token)
		const expiresAt = new Date(Date.now() + 7 * 86400_000)

		await db
			.update(enpProfiles)
			.set({
				bookingInviteTokenHash: hash,
				bookingInviteExpiresAt: expiresAt,
				updatedAt: new Date(),
			})
			.where(eq(enpProfiles.userId, ctx.userId))

		return { token, expiresAt: expiresAt.toISOString() }
	}

	async list(ctx: QlegalSessionContext | null): Promise<Appointment[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const rows =
			ctx.role === "enp"
				? await db
						.select()
						.from(appointments)
						.where(eq(appointments.enpUserId, ctx.userId))
						.orderBy(desc(appointments.createdAt))
				: ctx.role === "client"
					? await db
							.select()
							.from(appointments)
							.where(eq(appointments.clientUserId, ctx.userId))
							.orderBy(desc(appointments.createdAt))
					: await db
							.select()
							.from(appointments)
							.where(or(eq(appointments.enpUserId, ctx.userId), eq(appointments.clientUserId, ctx.userId)))
							.orderBy(desc(appointments.createdAt))

		return this.shapeMany(rows)
	}

	async getOne(ctx: QlegalSessionContext | null, id: string): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${id} not found` })

		this.assertAppointmentAccess(ctx, row)
		return (await this.shapeMany([row]))[0]!
	}

	async listAttachments(ctx: QlegalSessionContext | null, appointmentId: string): Promise<AppointmentAttachment[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db.select().from(appointments).where(eq(appointments.id, appointmentId)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		this.assertAppointmentAccess(ctx, row)

		try {
			const links = await db
				.select({
					fileObjectId: appointmentDocuments.fileObjectId,
					mime: fileObjects.mime,
					linkedAt: appointmentDocuments.createdAt,
					sizeBytes: fileObjects.sizeBytes,
					s3Key: fileObjects.s3Key,
					displayName: appointmentDocuments.displayName,
					documentType: appointmentDocuments.documentType,
				})
				.from(appointmentDocuments)
				.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
				.where(and(eq(appointmentDocuments.appointmentId, appointmentId), isNull(fileObjects.deletedAt)))
				.orderBy(desc(appointmentDocuments.createdAt))

			const fileIds = [...new Set(links.map(l => l.fileObjectId))]
			const qsByFile = new Map<string, { id: string; doconchainProjectUuid: string | null }>()
			if (fileIds.length > 0) {
				const qsRows = await db
					.select({
						id: quicksignProjects.id,
						documentFileObjectId: quicksignProjects.documentFileObjectId,
						doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
					})
					.from(quicksignProjects)
					.where(
						and(
							eq(quicksignProjects.enpUserId, row.enpUserId),
							inArray(quicksignProjects.documentFileObjectId, fileIds),
						),
					)
					.orderBy(desc(quicksignProjects.createdAt))

				for (const q of qsRows) {
					if (!qsByFile.has(q.documentFileObjectId)) {
						qsByFile.set(q.documentFileObjectId, {
							id: q.id,
							doconchainProjectUuid: q.doconchainProjectUuid,
						})
					}
				}
			}

			return links.map((r, idx) => {
				const qs = qsByFile.get(r.fileObjectId)
				const mimeRaw = r.mime
				const mimeStr =
					typeof mimeRaw === "string" && mimeRaw.trim().length > 0
						? mimeRaw.trim()
						: "application/octet-stream"
				const key = typeof r.s3Key === "string" ? r.s3Key.trim() : ""
				const storedDisplay =
					typeof r.displayName === "string" && r.displayName.trim().length > 0
						? r.displayName.trim()
						: undefined
				const documentName = storedDisplay ?? (key ? fileNameFromS3Key(key) : undefined)
				const docType =
					typeof r.documentType === "string" && r.documentType.trim().length > 0
						? r.documentType.trim()
						: undefined
				const sz = r.sizeBytes
				const sizeBytes =
					typeof sz === "number" && Number.isFinite(sz) && sz >= 0 ? Math.floor(sz) : undefined

				const out: AppointmentAttachment = {
					id: `${appointmentId}:${r.fileObjectId}:${idx}`,
					fileObjectId: r.fileObjectId,
					mimeType: mimeStr,
					linkedAt: dateToIsoOrEpoch(r.linkedAt),
				}
				if (documentName) out.documentName = documentName
				if (docType) out.documentType = docType
				if (sizeBytes !== undefined) out.sizeBytes = sizeBytes
				if (qs) {
					out.quicksignProjectId = qs.id
					out.doconchainProjectUuid = qs.doconchainProjectUuid
				}
				return out
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(`listAttachments failed appointmentId=${appointmentId}: ${msg}`)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to list attachments" })
		}
	}

	async linkMeetingDocument(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: { fileObjectId: string; documentName: string; documentType: string }
	): Promise<AppointmentAttachment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db.select().from(appointments).where(eq(appointments.id, appointmentId)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		// Authorize by appointment ownership first — session role can be stale ("none") on oRPC
		// when context hydration races, even for certified ENPs acting in a live meeting.
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the ENP for this appointment may upload session documents" })
		}
		if (row.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Documents can only be uploaded while the meeting is in session",
			})
		}

		await this.assertEnpMeetingDocumentFile(ctx.userId, input.fileObjectId)

		const displayName = input.documentName.trim()
		const documentType = input.documentType.trim()

		await this.ensureDoconchainProjectForMeetingDocument({
			enpUserId: ctx.userId,
			ctx,
			fileObjectId: input.fileObjectId,
			documentName: displayName,
			documentType,
		})

		const now = new Date()

		const existing = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, input.fileObjectId)
				)
			)
			.limit(1)

		if (!existing.length) {
			await db.insert(appointmentDocuments).values({
				appointmentId,
				fileObjectId: input.fileObjectId,
				displayName,
				documentType,
				createdAt: now,
			})
		} else {
			await db
				.update(appointmentDocuments)
				.set({ displayName, documentType })
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, input.fileObjectId)
					)
				)
		}

		const list = await this.listAttachments(ctx, appointmentId)
		const linked = list.find(a => a.fileObjectId === input.fileObjectId)
		if (!linked) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Document linked but could not be loaded" })
		}
		return linked
	}

	async create(ctx: QlegalSessionContext | null, input: CreateAppointment): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		let canBookAsClient = ctx.role === "client"

		if (!canBookAsClient) {
			const [existingClient] = await db
				.select({ userId: clientProfiles.userId })
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, ctx.userId))
				.limit(1)
			canBookAsClient = Boolean(existingClient)
		}

		// If account has not bootstrapped client profile yet, create a minimal one on first booking attempt.
		// This prevents false 403s for sessions still carrying role "none" during onboarding edges.
		if (!canBookAsClient && ctx.role === "none") {
			const [user] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, ctx.userId))
				.limit(1)
			if (user) {
				const { firstName, lastName } = splitDisplayName(user.name ?? "")
				await db
					.insert(clientProfiles)
					.values({
						userId: ctx.userId,
						firstName,
						lastName,
						updatedAt: new Date(),
					})
					.onConflictDoNothing({ target: clientProfiles.userId })
				canBookAsClient = true
			}
		}

		if (!canBookAsClient) {
			throw new ORPCError("FORBIDDEN", { message: "Only clients can request appointments" })
		}

		const clientKyc = await assertProfileKycVerified(ctx.userId, "client", "booking")
		if (!clientKyc.ok) {
			throw new ORPCError("FORBIDDEN", { message: clientKyc.detail })
		}

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, input.enpId)).limit(1)
		if (!enp || enp.certificateStatus !== "certified") {
			throw new ORPCError("NOT_FOUND", { message: "ENP not found or not certified" })
		}

		if (input.bookingInviteToken) {
			await this.assertValidBookingInvite(input.enpId, input.bookingInviteToken)
		}

		const fileIds = input.documentFileIds ?? []
		if (fileIds.length) {
			await this.assertAppointmentFiles(ctx.userId, fileIds)
		}

		const now = new Date()
		const [inserted] = await db
			.insert(appointments)
			.values({
				clientUserId: ctx.userId,
				enpUserId: input.enpId,
				title: input.title,
				description: input.description ?? null,
				status: "pending",
				kind: "standard",
				scheduledAt: new Date(input.scheduledAt),
				durationMinutes: input.durationMinutes,
				location: input.location ?? null,
				meetingUrl: input.meetingUrl ?? null,
				notes: input.notes ?? null,
				notarizationType: input.notarizationType,
				sessionMode: input.sessionMode,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!inserted) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Create failed" })

		if (fileIds.length) {
			await db.insert(appointmentDocuments).values(
				fileIds.map((fid: string) => ({
					appointmentId: inserted.id,
					fileObjectId: fid,
					createdAt: now,
				}))
			)
		}

		const shaped = (await this.shapeMany([inserted]))[0]!

		this.events.emitToUser(input.enpId, "appointments:pending", {
			appointmentId: inserted.id,
			clientId: ctx.userId,
		})

		return shaped
	}

	async updateStatus(
		ctx: QlegalSessionContext | null,
		id: string,
		status: Appointment["status"],
		declineReason?: string
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${id} not found` })

		this.assertAppointmentAccess(ctx, row)
		const isAssignedEnp = ctx.userId === row.enpUserId
		const isAssignedClient = ctx.userId === row.clientUserId

		if (status === "confirmed" || status === "declined") {
			if (!isAssignedEnp) {
				throw new ORPCError("FORBIDDEN", { message: "Only the assigned ENP can confirm or decline" })
			}
			if (row.status !== "pending") {
				throw new ORPCError("BAD_REQUEST", { message: "Only pending appointments can be confirmed or declined" })
			}
			if (status === "declined" && !declineReason?.trim()) {
				throw new ORPCError("BAD_REQUEST", { message: "declineReason is required when declining" })
			}
		} else if (status === "cancelled") {
			if (!isAssignedClient) {
				throw new ORPCError("FORBIDDEN", { message: "Only the client can cancel their appointment" })
			}
			if (row.status !== "pending") {
				throw new ORPCError("BAD_REQUEST", { message: "Only pending appointments can be cancelled" })
			}
		} else if (status === "in_session") {
			const isParticipant = isAssignedEnp || isAssignedClient
			if (!isParticipant) {
				throw new ORPCError("FORBIDDEN", { message: "Only the assigned ENP or client can join this session" })
			}
			if (row.status === "in_session") {
				await this.sessions.ensureRoomForAppointment(id)
				return (await this.shapeMany([row]))[0]!
			}
			if (row.status !== "confirmed") {
				throw new ORPCError("BAD_REQUEST", { message: "Only confirmed appointments can move to in session" })
			}
			if (isAssignedEnp) {
				const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
				if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
			}
			if (isAssignedClient) {
				const clientKyc = await assertProfileKycVerified(ctx.userId, "client")
				if (!clientKyc.ok) throw new ORPCError("FORBIDDEN", { message: clientKyc.detail })
			}
		} else if (status === "ended") {
			if (!isAssignedEnp) {
				throw new ORPCError("FORBIDDEN", { message: "Only the assigned ENP can end the session" })
			}
			if (row.status !== "in_session") {
				throw new ORPCError("BAD_REQUEST", { message: "Only an in-session appointment can be ended" })
			}
		} else {
			throw new ORPCError("BAD_REQUEST", { message: "Unsupported status transition via this endpoint" })
		}

		const now = new Date()
		const lead = env.APPOINTMENT_SESSION_LEAD_MINUTES

		let nextCanStart = false
		let nextCanRejoin = false
		if (status === "confirmed") {
			nextCanStart = computeCanStart({
				status: "confirmed",
				scheduledAt: row.scheduledAt,
				durationMinutes: row.durationMinutes,
				now,
				leadMinutes: lead,
			})
		} else if (status === "in_session") {
			nextCanRejoin = true
		}

		const [updated] = await db
			.update(appointments)
			.set({
				status,
				declineReason: status === "declined" ? (declineReason ?? null) : null,
				confirmedAt: status === "confirmed" ? now : row.confirmedAt,
				canStart: nextCanStart,
				canRejoin: nextCanRejoin,
				updatedAt: now,
			})
			.where(eq(appointments.id, id))
			.returning()

		if (!updated) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Update failed" })

		if (status === "in_session") {
			await this.sessions.ensureRoomForAppointment(id)
		}
		if (status === "ended") {
			await this.sessions.endRoomForAppointment(id)
			this.populateNotarialRegistryOnMeetingEnd(id, row.enpUserId, now)
		}

		const shaped = (await this.shapeMany([updated]))[0]!

		if (status === "confirmed" || status === "declined" || status === "in_session" || status === "ended") {
			const payload = { appointmentId: id, status }
			this.events.emitToUser(row.clientUserId, "appointments:updated", payload)
			if (row.enpUserId !== row.clientUserId) {
				this.events.emitToUser(row.enpUserId, "appointments:updated", payload)
			}
		}

		if (status === "confirmed" || status === "declined") {
			const [clientUser] = await db.select({ email: users.email }).from(users).where(eq(users.id, row.clientUserId)).limit(1)
			if (clientUser?.email) {
				const template = status === "confirmed" ? "appointment_confirmed" : "appointment_declined"
				await this.email.sendTransactional(clientUser.email, template, {
					appointmentTitle: row.title,
					scheduledAt: row.scheduledAt.toISOString(),
					enpName: shaped.enpName,
					declineReason: status === "declined" ? (declineReason ?? "") : "",
				})
			}
		}

		return shaped
	}

	private assertAppointmentAccess(ctx: QlegalSessionContext, row: typeof appointments.$inferSelect) {
		// Authorize by ownership first; role hydration can be temporarily stale ("none")
		// when session context is reconstructed in edge onboarding/auth flows.
		const ok = ctx.userId === row.enpUserId || ctx.userId === row.clientUserId
		if (!ok) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot access this appointment" })
		}
	}

	private async assertValidBookingInvite(enpUserId: string, plaintext: string) {
		const hash = sha256Hex(plaintext)
		const [row] = await db
			.select({
				hash: enpProfiles.bookingInviteTokenHash,
				expiresAt: enpProfiles.bookingInviteExpiresAt,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)

		const stored = row?.hash
		const exp = row?.expiresAt
		if (!stored || !exp || exp.getTime() < Date.now()) {
			throw new ORPCError("BAD_REQUEST", { message: "This ENP does not have an active booking invite" })
		}
		const a = Buffer.from(stored, "hex")
		const b = Buffer.from(hash, "hex")
		if (a.length !== b.length || !timingSafeEqual(a, b)) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid booking invite token" })
		}
	}

	private async resolveSubOrgIdsForEnp(
		ctx: QlegalSessionContext,
		enpUserId: string
	): Promise<string[]> {
		if (ctx.subOrgIds?.length) return ctx.subOrgIds
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return enp ? [enp.subOrgId] : []
	}

	private async loadEnpForDoconchain(enpUserId: string) {
		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				email: users.email,
				rollNo: enpProfiles.rollNo,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				ptrNo: enpProfiles.ptrNo,
				ptrLocation: enpProfiles.ptrLocation,
				ptrDate: enpProfiles.ptrDate,
				ibpNo: enpProfiles.ibpNo,
				ibpDate: enpProfiles.ibpDate,
				mcleNo: enpProfiles.mcleNo,
				mclePeriod: enpProfiles.mclePeriod,
				mcleDate: enpProfiles.mcleDate,
				notaryAddress: enpProfiles.notaryAddress,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return row
	}

	/**
	 * Mint DocOnChain token for the uploading ENP email, create project from PDF, persist uuid on quicksign_projects.
	 * `appointment_id` is left null so multiple meeting instruments per appointment are allowed (unique is per appointment on that column).
	 */
	private async ensureDoconchainProjectForMeetingDocument(args: {
		enpUserId: string
		ctx: QlegalSessionContext
		fileObjectId: string
		documentName: string
		documentType: string
	}): Promise<void> {
		const [fileRow] = await db
			.select({ mime: fileObjects.mime })
			.from(fileObjects)
			.where(eq(fileObjects.id, args.fileObjectId))
			.limit(1)
		const mime = (fileRow?.mime ?? "").toLowerCase()
		if (mime !== "application/pdf") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"DocOnChain requires a PDF for in-meeting upload. Upload a PDF file, or use a different format only for local viewing.",
			})
		}

		const [existingQs] = await db
			.select({
				id: quicksignProjects.id,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, args.enpUserId),
					eq(quicksignProjects.documentFileObjectId, args.fileObjectId)
				)
			)
			.limit(1)

		if (existingQs?.doconchainProjectUuid?.trim()) {
			return
		}

		const enp = await this.loadEnpForDoconchain(args.enpUserId)
		if (!enp?.email?.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required for DocOnChain" })
		}

		const subOrgIds = await this.resolveSubOrgIdsForEnp(args.ctx, args.enpUserId)
		if (!subOrgIds.length) {
			throw new ORPCError("BAD_REQUEST", { message: "No sub-organization context for file access" })
		}

		const { stream } = await this.files.openDownloadStream(args.fileObjectId, subOrgIds)
		const pdf = await readableToBuffer(stream)
		const docStamp = buildDoconchainStampJsonFromEnpRow(enp)

		try {
			const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })
			if (env.DOCONCHAIN_LOG_SENSITIVE === "true") {
				this.log.warn(`DC TOKEN (sensitive) meeting.upload email=${enp.email} token=${token}`)
			}
			const { uuid } = await this.dc.createProjectFromPdf({
				token,
				pdf,
				filename: pdfFilenameForDoconchain(args.documentName),
				documentStampJson: docStamp,
			})
			if (env.DOCONCHAIN_LOG_SENSITIVE === "true") {
				this.log.warn(`DC PROJECT (sensitive) meeting.upload uuid=${uuid} email=${enp.email}`)
			} else {
				this.log.debug(`DC meeting project created uuid=…${uuid.slice(-12)} email=${enp.email}`)
			}

			const now = new Date()
			const qsDescription = `Meeting · ${args.documentType}`
			if (existingQs) {
				await db
					.update(quicksignProjects)
					.set({
						doconchainProjectUuid: uuid,
						title: args.documentName,
						description: qsDescription,
						status: "pending_signatures",
						updatedAt: now,
					})
					.where(eq(quicksignProjects.id, existingQs.id))
				return
			}

			await db.insert(quicksignProjects).values({
				enpUserId: args.enpUserId,
				documentFileObjectId: args.fileObjectId,
				title: args.documentName,
				description: qsDescription,
				status: "pending_signatures",
				doconchainProjectUuid: uuid,
				appointmentId: null,
				expiresAt: new Date(now.getTime() + 14 * 86400000),
				createdAt: now,
				updatedAt: now,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(`meeting DocOnChain project failed file=${args.fileObjectId}: ${msg}`)
			throw new ORPCError("BAD_REQUEST", {
				message: `Could not create DocOnChain project: ${msg.slice(0, 280)}`,
			})
		}
	}

	private async assertEnpMeetingDocumentFile(enpUserId: string, fileId: string) {
		const [file] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, fileId),
					eq(fileObjects.ownerUserId, enpUserId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) {
			throw new ORPCError("BAD_REQUEST", {
				message: "File is missing, not owned by you, or not marked as an appointment attachment",
			})
		}
	}

	private async assertAppointmentFiles(clientUserId: string, fileIds: string[]) {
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
				message: "One or more files are missing, not owned by you, or not marked as appointment attachments",
			})
		}
	}

	private async shapeMany(rows: (typeof appointments.$inferSelect)[]): Promise<Appointment[]> {
		if (!rows.length) return []

		const userIds = [...new Set(rows.flatMap(r => [r.clientUserId, r.enpUserId]))]
		const names = await this.loadDisplayNames(userIds)

		const ids = rows.map(r => r.id)
		const counts =
			ids.length === 0
				? []
				: await db
						.select({
							appointmentId: appointmentDocuments.appointmentId,
							n: count(appointmentDocuments.fileObjectId),
						})
						.from(appointmentDocuments)
						.where(inArray(appointmentDocuments.appointmentId, ids))
						.groupBy(appointmentDocuments.appointmentId)

		const countMap = new Map(counts.map(c => [c.appointmentId, c.n]))

		const lead = env.APPOINTMENT_SESSION_LEAD_MINUTES
		const now = new Date()

		return rows.map(row => {
			const clientName = names.get(row.clientUserId) ?? "Client"
			const enpName = names.get(row.enpUserId) ?? "ENP"
			const canStart = computeCanStart({
				status: row.status,
				scheduledAt: row.scheduledAt,
				durationMinutes: row.durationMinutes,
				now,
				leadMinutes: lead,
			})
			return {
				id: row.id,
				clientId: row.clientUserId,
				clientName,
				enpId: row.enpUserId,
				enpName,
				title: row.title,
				description: row.description,
				status: row.status,
				scheduledAt: row.scheduledAt.toISOString(),
				durationMinutes: row.durationMinutes,
				location: row.location,
				isVirtual: row.sessionMode === "remote",
				meetingUrl: row.meetingUrl,
				notes: row.notes,
				notarizationType: row.notarizationType,
				sessionMode: row.sessionMode,
				kind: row.kind,
				declineReason: row.declineReason,
				documentsCount: countMap.get(row.id) ?? 0,
				canStart,
				canRejoin: computeCanRejoin(row.status),
				createdAt: row.createdAt,
				updatedAt: row.updatedAt,
			}
		})
	}

	private async loadDisplayNames(userIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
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
}

function splitCityProvince(raw: string | null | undefined): [string, string] {
	if (!raw) return ["", ""]
	const parts = raw.split(",").map(s => s.trim())
	if (parts.length >= 2) return [parts[0]!, parts.slice(1).join(", ")]
	return [raw.trim(), ""]
}
