import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { asc, desc, eq, max, sql } from "drizzle-orm"

import type { QuicksignErrorCode, QuicksignProject } from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	enpProfiles,
	quicksignProjects,
	quicksignSigners,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { DoconchainProjectProvisionService } from "@/services/doconchain/doconchain-project-provision.service"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { buildQuicksignSessionInviteEmail } from "@/services/email/quicksign-session-invite-email"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { doconchainOrgEmailFallback, env, publicAppUrl } from "@/config/env.config"
import { EventsService } from "../events/events.service"
import { FilesService } from "../files/files.service"
import { MeetingSignersService } from "../sessions/meeting-signers.service"
import { SessionsService } from "../sessions/sessions.service"

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "ENP"
}

function throwQuicksign(
	code: QuicksignErrorCode,
	message: string,
	extra?: { projectId?: string }
): never {
	throw new ORPCError("BAD_REQUEST", {
		message,
		data: { quicksign: { code, ...extra } },
	} as never)
}

type ProjectRow = typeof quicksignProjects.$inferSelect
type SignerRow = typeof quicksignSigners.$inferSelect

@Injectable()
export class QuicksignService {
	private readonly log = new Logger(QuicksignService.name)

	constructor(
		private readonly files: FilesService,
		private readonly dc: DoconchainAdapterService,
		private readonly doconchainProvision: DoconchainProjectProvisionService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly events: EventsService,
		@Inject(forwardRef(() => SessionsService))
		private readonly sessions: SessionsService,
		@Inject(forwardRef(() => MeetingSignersService))
		private readonly meetingSigners: MeetingSignersService
	) {}

	private async resolveSubOrgIds(ctx: QlegalSessionContext): Promise<string[]> {
		if (ctx.subOrgIds?.length) return ctx.subOrgIds
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, ctx.userId))
			.limit(1)
		return enp ? [enp.subOrgId] : []
	}

	private assertEnp(ctx: QlegalSessionContext | null): asserts ctx is QlegalSessionContext {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (ctx.role !== "enp")
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can use QuickSign" })
	}

	private async loadEnpRow(enpUserId: string) {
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

	private async assertQsDocumentFile(fileId: string, enpUserId: string, subOrgIds: string[]) {
		const row = await this.files.getActiveRecordForTenant(fileId, subOrgIds)
		if (!row || row.ownerUserId !== enpUserId || row.purpose !== "qs_original") {
			throwQuicksign(
				"FILE_NOT_ACCESSIBLE",
				"File must be an uploaded QuickSign original owned by you"
			)
		}
	}

	private async loadProjectForEnp(id: string, enpUserId: string): Promise<ProjectRow> {
		const [row] = await db
			.select()
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, id))
			.limit(1)
		if (!row || row.enpUserId !== enpUserId) {
			throw new ORPCError("NOT_FOUND", { message: `QuickSign project ${id} not found` })
		}
		return row
	}

	private async loadSigners(projectId: string): Promise<SignerRow[]> {
		return db
			.select()
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, projectId))
			.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt))
	}

	private documentUrlPlaceholder(fileId: string): string {
		return `https://files.qlegal.invalid/${fileId}`
	}

	private async shapeProject(row: ProjectRow, signers: SignerRow[]): Promise<QuicksignProject> {
		const enpRow = await this.loadEnpRow(row.enpUserId)
		const ownerName = enpRow ? formatEnpName(enpRow) : "ENP"
		return {
			id: row.id,
			title: row.title,
			description: row.description,
			ownerId: row.enpUserId,
			ownerName,
			status: row.status,
			documentFileId: row.documentFileObjectId,
			documentUrl: this.documentUrlPlaceholder(row.documentFileObjectId),
			doconchainProjectUuid: row.doconchainProjectUuid,
			appointmentId: row.appointmentId,
			plotCompletedAt: row.plotCompletedAt?.toISOString() ?? null,
			signatories: signers.map(s => ({
				id: s.id,
				name: `${s.firstName} ${s.lastName}`.trim(),
				email: s.email,
				signedAt: s.signedAt?.toISOString() ?? null,
				order: s.sequenceOrder,
			})),
			expiresAt: row.expiresAt?.toISOString() ?? null,
			completedAt: row.completedAt?.toISOString() ?? null,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}
	}

	async list(ctx: QlegalSessionContext | null) {
		this.assertEnp(ctx)
		const rows = await db
			.select()
			.from(quicksignProjects)
			.where(eq(quicksignProjects.enpUserId, ctx.userId))
			.orderBy(desc(quicksignProjects.createdAt))
		const result: QuicksignProject[] = []
		for (const r of rows) {
			const signers = await this.loadSigners(r.id)
			result.push(await this.shapeProject(r, signers))
		}
		return result
	}

	async getOne(ctx: QlegalSessionContext | null, id: string) {
		this.assertEnp(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		const signers = await this.loadSigners(id)
		return this.shapeProject(row, signers)
	}

	async create(
		ctx: QlegalSessionContext | null,
		input: { title: string; description?: string; documentFileId: string }
	) {
		this.assertEnp(ctx)
		const subOrgIds = await this.resolveSubOrgIds(ctx)
		if (!subOrgIds.length) {
			throw new ORPCError("BAD_REQUEST", { message: "No sub-organization context for QuickSign" })
		}
		await this.assertQsDocumentFile(input.documentFileId, ctx.userId, subOrgIds)

		const now = new Date()
		const [inserted] = await db
			.insert(quicksignProjects)
			.values({
				enpUserId: ctx.userId,
				documentFileObjectId: input.documentFileId,
				title: input.title,
				description: input.description ?? null,
				status: "draft",
				expiresAt: new Date(now.getTime() + 14 * 86400000),
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!inserted)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "QuickSign create failed" })

		try {
			const uuid = await this.doconchainProvision.createProjectUuidFromPdfFile({
				enpUserId: ctx.userId,
				subOrgIds,
				fileObjectId: input.documentFileId,
				documentName: input.title,
				logContext: "quicksign.createProject",
			})
			const [updated] = await db
				.update(quicksignProjects)
				.set({
					doconchainProjectUuid: uuid,
					status: "pending_signatures",
					updatedAt: new Date(),
				})
				.where(eq(quicksignProjects.id, inserted.id))
				.returning()
			return this.shapeProject(updated!, [])
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.toLowerCase().includes("expired")) {
				throwQuicksign(
					"DC_PROJECT_EXPIRED",
					"DOCONCHAIN reported this project or session expired. Recreate the project.",
					{ projectId: inserted.id }
				)
			}
			throwQuicksign(
				"DC_PROJECT_CREATE_FAILED",
				`Could not create DOCONCHAIN project: ${msg.slice(0, 280)}`,
				{ projectId: inserted.id }
			)
		}
	}

	async retryDcProject(ctx: QlegalSessionContext | null, id: string) {
		this.assertEnp(ctx)
		const subOrgIds = await this.resolveSubOrgIds(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		await this.assertQsDocumentFile(row.documentFileObjectId, ctx.userId, subOrgIds)

		try {
			const uuid = await this.doconchainProvision.createProjectUuidFromPdfFile({
				enpUserId: ctx.userId,
				subOrgIds,
				fileObjectId: row.documentFileObjectId,
				documentName: row.title,
				logContext: "quicksign.retryDcProject",
			})
			const [updated] = await db
				.update(quicksignProjects)
				.set({
					doconchainProjectUuid: uuid,
					status: "pending_signatures",
					updatedAt: new Date(),
				})
				.where(eq(quicksignProjects.id, id))
				.returning()
			const signers = await this.loadSigners(id)
			return this.shapeProject(updated!, signers)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throwQuicksign("DC_PROJECT_CREATE_FAILED", `Retry failed: ${msg.slice(0, 280)}`)
		}
	}

	async addSigner(
		ctx: QlegalSessionContext | null,
		input: { id: string; firstName: string; lastName: string; email: string; order?: number }
	) {
		this.assertEnp(ctx)
		const row = await this.loadProjectForEnp(input.id, ctx.userId)
		if (!row.doconchainProjectUuid) {
			throwQuicksign("INVALID_STATE", "Create the DOCONCHAIN project before adding signers")
		}

		const [seqRow] = await db
			.select({ maxSeq: max(quicksignSigners.sequenceOrder) })
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, row.id))
		const seq = Number(seqRow?.maxSeq ?? 0) + 1

		try {
			const enp = await this.loadEnpRow(ctx.userId)
			if (!enp) throw new Error("ENP profile missing")
			const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })
			const isEnpSigner = input.email.trim().toLowerCase() === enp.email.trim().toLowerCase()
			await this.dc.addSigner({
				token,
				projectUuid: row.doconchainProjectUuid,
				email: input.email,
				firstName: input.firstName,
				lastName: input.lastName,
				sequence: seq,
				signerType: isEnpSigner ? "ME" : "GUEST",
				allowMock: false,
			})
			this.log.debug(
				`DC addSigner quicksign project=…${row.doconchainProjectUuid.slice(-8)} seq=${seq} email=${input.email} type=${isEnpSigner ? "ME" : "GUEST"}`
			)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throwQuicksign(
				"DC_SIGNER_FAILED",
				`Could not register signer in DOCONCHAIN: ${msg.slice(0, 240)}`
			)
		}

		const now = new Date()
		const [sig] = await db
			.insert(quicksignSigners)
			.values({
				projectId: row.id,
				firstName: input.firstName,
				lastName: input.lastName,
				email: input.email,
				sequenceOrder: seq,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!sig) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Signer insert failed" })

		const signers = await this.loadSigners(row.id)
		return this.shapeProject(row, signers)
	}

	async getPlotLink(
		ctx: QlegalSessionContext | null,
		id: string
	): Promise<{ plotLink: string; doconchainProjectUuid: string }> {
		this.assertEnp(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		if (!row.doconchainProjectUuid) {
			throwQuicksign("INVALID_STATE", "DOCONCHAIN project is not ready yet")
		}
		const enp = await this.loadEnpRow(ctx.userId)
		if (!enp) throw new ORPCError("BAD_REQUEST", { message: "ENP profile missing" })

		this.dc.clearTokenCacheForEmail(enp.email)
		const orgFb = doconchainOrgEmailFallback()
		if (orgFb) {
			this.dc.clearTokenCacheForEmail(orgFb)
		}

		try {
			const token = await this.dc.getAccessToken(enp.email)
			const plotLink = await this.dc.getPlotLinkNormalized({
				token,
				projectUuid: row.doconchainProjectUuid,
			})
			return { plotLink, doconchainProjectUuid: row.doconchainProjectUuid }
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throwQuicksign("DC_PLOT_LINK_FAILED", msg.slice(0, 280))
		}
	}

	async completePlotting(ctx: QlegalSessionContext | null, id: string) {
		this.assertEnp(ctx)
		await this.loadProjectForEnp(id, ctx.userId)
		const now = new Date()
		const [updated] = await db
			.update(quicksignProjects)
			.set({ plotCompletedAt: now, updatedAt: now })
			.where(eq(quicksignProjects.id, id))
			.returning()
		const signers = await this.loadSigners(id)
		return this.shapeProject(updated!, signers)
	}

	private formatNotarizationLabel(
		type:
			| "acknowledgment"
			| "jurat"
			| "oath_affirmation"
			| "copy_certification"
			| "signature_witnessing"
	): string {
		return type.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())
	}

	private async resolveClientUserIdForSigner(
		signerEmail: string,
		explicitClientUserId?: string
	): Promise<string> {
		if (explicitClientUserId?.trim()) {
			const [profile] = await db
				.select({ userId: clientProfiles.userId })
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, explicitClientUserId.trim()))
				.limit(1)
			if (!profile) {
				throw new ORPCError("BAD_REQUEST", {
					message: "clientUserId must be a registered client profile",
				})
			}
			return profile.userId
		}

		const normalized = signerEmail.trim().toLowerCase()
		const [client] = await db
			.select({ userId: users.id })
			.from(users)
			.innerJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(sql`lower(${users.email}) = ${normalized}`)
			.limit(1)

		if (!client) {
			throwQuicksign(
				"SIGNER_NOT_REGISTERED",
				`No registered client account found for ${signerEmail}. The signer must create an account with this email before you can schedule the session.`
			)
		}
		return client.userId
	}

	private async resolveSignDocumentUrl(
		projectUuid: string,
		signerEmail: string
	): Promise<string> {
		try {
			const token = await this.dc.getAccessToken(signerEmail, { allowOrgFallback: false })
			return await this.dc.getSignLink({
				token,
				projectUuid,
				email: signerEmail,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`QuickSign sign link fallback for ${projectUuid.slice(0, 8)}…: ${msg.slice(0, 120)}`)
			const app = env.DOCONCHAIN_APP_URL ?? "https://stg-app.doconchain.com"
			return `${app.replace(/\/$/, "")}/sign/${projectUuid}`
		}
	}

	async finalize(
		ctx: QlegalSessionContext | null,
		input: {
			id: string
			clientUserId?: string
			scheduledAt?: string
			durationMinutes?: number
			title?: string
			notarizationType:
				| "acknowledgment"
				| "jurat"
				| "oath_affirmation"
				| "copy_certification"
				| "signature_witnessing"
			sessionMode: "remote" | "in_person" | "hybrid"
			notes?: string
		}
	) {
		this.assertEnp(ctx)
		const row = await this.loadProjectForEnp(input.id, ctx.userId)
		if (!row.plotCompletedAt) {
			throwQuicksign("INVALID_STATE", "Complete plotting before scheduling the QuickSign session")
		}
		const signers = await this.loadSigners(row.id)
		if (!signers.length) {
			throwQuicksign("INVALID_STATE", "Add at least one signer before finalizing")
		}
		if (row.appointmentId) {
			throwQuicksign("INVALID_STATE", "This QuickSign project is already linked to an appointment")
		}
		if (!row.doconchainProjectUuid?.trim()) {
			throwQuicksign("INVALID_STATE", "E-sign project is not ready yet")
		}

		const primarySigner = signers[0]!
		const clientUserId = await this.resolveClientUserIdForSigner(
			primarySigner.email,
			input.clientUserId
		)

		const now = new Date()
		const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : now
		if (Number.isNaN(scheduledAt.getTime())) {
			throw new ORPCError("BAD_REQUEST", { message: "scheduledAt must be a valid ISO datetime" })
		}
		const durationMinutes = input.durationMinutes ?? 60
		const title = input.title?.trim() || row.title
		const description = [row.description, input.notes?.trim()].filter(Boolean).join("\n\n") || null
		const projectUuid = row.doconchainProjectUuid.trim()

		const [apt] = await db
			.insert(appointments)
			.values({
				clientUserId,
				enpUserId: ctx.userId,
				title,
				description,
				status: "in_session",
				scheduledAt,
				durationMinutes,
				kind: "quicksign",
				notarizationType: input.notarizationType,
				sessionMode: input.sessionMode,
				confirmedAt: now,
				canStart: true,
				canRejoin: true,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!apt) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Appointment create failed" })

		await db.insert(appointmentDocuments).values({
			appointmentId: apt.id,
			fileObjectId: row.documentFileObjectId,
			displayName: title,
			documentType: input.notarizationType,
			createdAt: now,
		})

		await db
			.update(quicksignProjects)
			.set({ appointmentId: apt.id, updatedAt: now })
			.where(eq(quicksignProjects.id, row.id))

		await this.sessions.ensureRoomForAppointment(apt.id)

		await this.meetingSigners.setMeetingDocumentSigners(
			ctx,
			apt.id,
			row.documentFileObjectId,
			[
				{ userId: clientUserId, role: "principal" },
				{ userId: ctx.userId, role: "notary" },
			]
		)

		const appBase = publicAppUrl()
		const lobbyPath = `/appointments/${apt.id}/lobby`
		const clientJoinUrl = `${appBase}${lobbyPath}`
		const enpJoinUrl = `${appBase}${lobbyPath}`
		const signDocumentUrl = await this.resolveSignDocumentUrl(projectUuid, primarySigner.email)

		const enpRow = await this.loadEnpRow(ctx.userId)
		const enpName = enpRow ? formatEnpName(enpRow) : "ENP"
		const signerName = `${primarySigner.firstName} ${primarySigner.lastName}`.trim() || primarySigner.email

		const invite = buildQuicksignSessionInviteEmail({
			recipientName: signerName,
			enpName,
			documentTitle: title,
			notarizationTypeLabel: this.formatNotarizationLabel(input.notarizationType),
			joinSessionUrl: clientJoinUrl,
			signDocumentUrl,
		})

		await this.email.sendQuicksignSessionInvite(primarySigner.email, invite)

		const payload = { appointmentId: apt.id, status: "in_session" as const }
		this.events.emitToUser(clientUserId, "appointments:updated", payload)
		if (ctx.userId !== clientUserId) {
			this.events.emitToUser(ctx.userId, "appointments:updated", payload)
		}

		return {
			appointmentId: apt.id,
			quicksignProjectId: row.id,
			doconchainProjectUuid: row.doconchainProjectUuid,
			clientJoinUrl,
			enpJoinUrl,
			signDocumentUrl,
		}
	}
}
