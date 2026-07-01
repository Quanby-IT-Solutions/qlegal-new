import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray } from "drizzle-orm"

import {
	formatEnbEntryNumber,
	requiresNotarialAttestation,
	type MeetingEnbSignatureRequest,
	type MeetingEnbSigningStatus,
	type SignMeetingEnbEntryInput,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	enpProfiles,
	meetingEnbSignatureRequests,
	meetingSignatureRequests,
	quicksignProjects,
	registryActs,
	sessionRoomGuests,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { buildEnbSigningInviteEmail } from "@/services/email/enb-signing-invite-email"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { AppointmentsService } from "@/modules/v1/appointments/appointments.service"
import { EventsService } from "@/modules/v1/events/events.service"
import { IenAttestationService } from "@/modules/v1/ien-attestation/ien-attestation.service"
import {
	ensurePreSignedMeetingQuicksignRow,
	isPreSignedMeetingDocument,
} from "@/modules/v1/quicksign/lib/pre-signed-meeting-document"
import { pruneOrphanAppointmentDocumentLinks } from "@/modules/v1/quicksign/lib/prune-orphan-appointment-document-links"
import { RegistryService } from "@/modules/v1/registry/registry.service"

const MEETING_FILE_DEDUPE_PREFIX = "qlegal-file:"

function parseFileObjectIdFromDescription(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	const segments = description.includes("|") ? description.split("|") : [description]
	for (const part of segments) {
		const segment = part.trim()
		if (segment.startsWith(MEETING_FILE_DEDUPE_PREFIX)) {
			return segment.slice(MEETING_FILE_DEDUPE_PREFIX.length).trim() || null
		}
	}
	return null
}

@Injectable()
export class MeetingEnbSigningService {
	private readonly log = new Logger(MeetingEnbSigningService.name)

	constructor(
		private readonly registry: RegistryService,
		private readonly events: EventsService,
		private readonly ienAttestation: IenAttestationService,
		private readonly notarizedArchive: NotarizedPdfArchiveService,
		@Inject(forwardRef(() => AppointmentsService))
		private readonly appointments: AppointmentsService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	async getStatus(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingEnbSigningStatus> {
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)
		return this.buildStatus(apt, ctx!.userId)
	}

	async startEnbSigning(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingEnbSigningStatus> {
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		if (ctx!.userId !== apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned notary can start ENB signing",
			})
		}
		if (!this.enbOperationsAllowed(apt)) {
			throw new ORPCError("BAD_REQUEST", {
				message: this.isIenQuicksignAppointment(apt)
					? "ENB signing is not available for this notarization"
					: "ENB signing can only start during an active session",
			})
		}
		if (apt.enbSigningStatus === "completed") {
			return this.buildStatus(apt, ctx.userId)
		}

		await this.assertAllMeetingDocumentsSigned(apt.id, apt.enpUserId)

		const now = new Date()
		if (apt.enbSigningStatus === "not_started") {
			const retryDelaysMs = [0, 3_000, 8_000, 15_000]
			let created = 0
			let acts: { id: string }[] = []

			for (const delayMs of retryDelaysMs) {
				if (delayMs > 0) {
					await new Promise(resolve => setTimeout(resolve, delayMs))
				}
				const result = await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
				})
				created = result.created
				acts = await db
					.select({ id: registryActs.id })
					.from(registryActs)
					.where(eq(registryActs.appointmentId, apt.id))
				if (acts.length > 0) break
			}

			this.log.log(`ENB signing: synced ${created} draft registry act(s) for appointment ${apt.id}`)

			if (!acts.length) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Could not prepare the notarial book entry yet. Wait a moment for DocOnChain to finalize the document, then try Complete notarization again.",
				})
			}

			await this.createSignatureRequests(apt.id, apt.clientUserId)

			const requests = await db
				.select({ id: meetingEnbSignatureRequests.id })
				.from(meetingEnbSignatureRequests)
				.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))

			if (!requests.length) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Notarial book signing could not be started. Ensure the document is fully notarized and try again.",
				})
			}
		}

		const [updated] = await db
			.update(appointments)
			.set({
				enbSigningStatus: "active",
				enbSigningStartedAt: apt.enbSigningStartedAt ?? now,
				updatedAt: now,
			})
			.where(eq(appointments.id, apt.id))
			.returning()

		const nextApt = updated ?? apt
		await this.maybeCompleteSigning(nextApt)
		const status = await this.buildStatus(
			(await db.select().from(appointments).where(eq(appointments.id, apt.id)).limit(1))[0] ??
				nextApt,
			ctx.userId
		)
		await this.emitSigningUpdate(apt.id, status)
		if (status.status === "active" && status.pendingCount > 0) {
			try {
				await this.notifyEnbSignersForCurrentTurn(nextApt, {
					forceResend: apt.enbSigningStatus === "active",
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`ENB signing invite email failed appointment=${apt.id}: ${msg.slice(0, 200)}`)
			}
		}
		return status
	}

	async listRequests(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingEnbSignatureRequest[]> {
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)
		return this.loadAllRequests(apt.id)
	}

	async signEntry(
		ctx: QlegalSessionContext | null,
		input: SignMeetingEnbEntryInput
	): Promise<{ ok: boolean; status: MeetingEnbSigningStatus }> {
		const apt = await this.loadAppointmentForMeeting(ctx, input.meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)
		if (!this.enbOperationsAllowed(apt)) {
			throw new ORPCError("BAD_REQUEST", { message: "Session is no longer active" })
		}
		if (apt.enbSigningStatus !== "active") {
			throw new ORPCError("BAD_REQUEST", { message: "ENB signing is not active for this session" })
		}

		const [row] = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(
				and(
					eq(meetingEnbSignatureRequests.id, input.requestId),
					eq(meetingEnbSignatureRequests.appointmentId, apt.id)
				)
			)
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Signature request not found" })
		if (row.signerUserId !== ctx!.userId) {
			throw new ORPCError("FORBIDDEN", { message: "You may only sign your own ENB entry" })
		}
		if (row.signerRole === "witness") {
			await this.assertPrincipalEnbSignedBeforeWitness(apt.id)
		}
		if (row.status === "signed") {
			const status = await this.buildStatus(apt, ctx.userId)
			return { ok: true, status }
		}

		const [act] = await db
			.select({ description: registryActs.description })
			.from(registryActs)
			.where(eq(registryActs.id, row.registryActId))
			.limit(1)
		const documentFileId = parseFileObjectIdFromDescription(act?.description)
		if (documentFileId) {
			await this.ienAttestation.recordAppointmentAttestationIfRequired(
				ctx,
				apt.id,
				documentFileId,
				row.signerRole
			)
		}

		const acknowledgment = input.signatureAcknowledgment.trim()
		const now = new Date()
		await db
			.update(meetingEnbSignatureRequests)
			.set({
				status: "signed",
				signatureAcknowledgment: acknowledgment,
				signatureImageData: input.signatureImageData,
				signedAt: now,
				updatedAt: now,
			})
			.where(eq(meetingEnbSignatureRequests.id, row.id))

		const [freshApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, apt.id))
			.limit(1)
		if (freshApt) await this.maybeCompleteSigning(freshApt)

		try {
			await this.notifyEnbSignersForCurrentTurn(freshApt ?? apt)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`ENB witness invite after sign appointment=${apt.id}: ${msg.slice(0, 200)}`)
		}

		const [finalApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, apt.id))
			.limit(1)
		const status = await this.buildStatus(finalApt ?? apt, ctx.userId)
		await this.emitSigningUpdate(apt.id, status)
		return { ok: true, status }
	}

	private async createSignatureRequests(appointmentId: string, fallbackClientUserId: string) {
		const acts = await db
			.select()
			.from(registryActs)
			.where(eq(registryActs.appointmentId, appointmentId))
			.orderBy(asc(registryActs.createdAt))

		if (!acts.length) return

		const fileIds = acts
			.map(a => parseFileObjectIdFromDescription(a.description))
			.filter((id): id is string => Boolean(id))

		const signerRows =
			fileIds.length > 0
				? await db
						.select({
							documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
							signerUserId: meetingSignatureRequests.signerUserId,
							signerRole: meetingSignatureRequests.signerRole,
						})
						.from(meetingSignatureRequests)
						.where(
							and(
								eq(meetingSignatureRequests.appointmentId, appointmentId),
								inArray(meetingSignatureRequests.documentFileObjectId, fileIds),
								inArray(meetingSignatureRequests.signerRole, ["principal", "witness"])
							)
						)
				: []

		const signersByFile = new Map<
			string,
			{ signerUserId: string; signerRole: "principal" | "witness" }[]
		>()
		for (const r of signerRows) {
			const role = r.signerRole === "witness" ? "witness" : "principal"
			const list = signersByFile.get(r.documentFileObjectId) ?? []
			if (!list.some(p => p.signerUserId === r.signerUserId)) {
				list.push({ signerUserId: r.signerUserId, signerRole: role })
			}
			signersByFile.set(r.documentFileObjectId, list)
		}

		const userIds = new Set<string>()
		for (const act of acts) {
			const fileId = parseFileObjectIdFromDescription(act.description)
			const signers = fileId
				? (signersByFile.get(fileId) ?? [
						{ signerUserId: fallbackClientUserId, signerRole: "principal" as const },
					])
				: [{ signerUserId: fallbackClientUserId, signerRole: "principal" as const }]
			for (const s of signers) userIds.add(s.signerUserId)
		}
		const names = await this.loadDisplayNames([...userIds])
		const now = new Date()

		for (const act of acts) {
			const fileId = parseFileObjectIdFromDescription(act.description)
			const signers = fileId
				? (signersByFile.get(fileId) ?? [
						{ signerUserId: fallbackClientUserId, signerRole: "principal" as const },
					])
				: [{ signerUserId: fallbackClientUserId, signerRole: "principal" as const }]
			const entryNumber =
				act.entryNumber?.trim() ||
				formatEnbEntryNumber({
					actNumber: act.actNumber,
					pageNo: act.pageNo,
					executedAt: act.executedAt,
				})

			for (const signer of this.orderEnbSigners(signers)) {
				const defaultName = signer.signerRole === "witness" ? "Witness" : "Principal"
				const signerName = names.get(signer.signerUserId) ?? defaultName
				await db
					.insert(meetingEnbSignatureRequests)
					.values({
						appointmentId,
						registryActId: act.id,
						signerUserId: signer.signerUserId,
						signerRole: signer.signerRole,
						signerName,
						entryNumber,
						documentTitle: act.title,
						status: "pending",
						createdAt: now,
						updatedAt: now,
					})
					.onConflictDoNothing({
						target: [
							meetingEnbSignatureRequests.registryActId,
							meetingEnbSignatureRequests.signerUserId,
						],
					})
			}
		}
	}

	private async maybeCompleteSigning(apt: typeof appointments.$inferSelect) {
		const rows = await db
			.select({ status: meetingEnbSignatureRequests.status })
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))

		if (!rows.length) {
			if (apt.enbSigningStatus === "active") {
				this.log.warn(
					`ENB signing: appointment ${apt.id} is active but has no signature requests — not auto-completing`
				)
				return
			}
			const now = new Date()
			const [updated] = await db
				.update(appointments)
				.set({
					enbSigningStatus: "completed",
					enbSigningCompletedAt: now,
					updatedAt: now,
				})
				.where(eq(appointments.id, apt.id))
				.returning()
			if (updated) {
				await this.finalizeIenQuicksignIfReady(updated)
			}
			return
		}

		const allSigned = rows.every(r => r.status === "signed")
		if (!allSigned) return

		const now = new Date()
		const [updated] = await db
			.update(appointments)
			.set({
				enbSigningStatus: "completed",
				enbSigningCompletedAt: now,
				updatedAt: now,
			})
			.where(eq(appointments.id, apt.id))
			.returning()

		if (updated) {
			await this.finalizeIenQuicksignIfReady(updated)
		}
	}

	private async finalizeIenQuicksignIfReady(apt: typeof appointments.$inferSelect): Promise<void> {
		if (apt.kind !== "quicksign" || apt.sessionMode !== "in_person") return
		if (apt.enbSigningStatus !== "completed") return
		try {
			await this.registry.syncActsFromEndedMeeting({
				appointmentId: apt.id,
				enpUserId: apt.enpUserId,
				meetingEndedAt: new Date(),
				allowDuringActiveSession: true,
				allowWhenMeetingSignaturesComplete: true,
			})
			await this.appointments.completeIenQuicksignAppointmentForNotarialBook(apt.id, apt.enpUserId)
			const projects = await db
				.select({ id: quicksignProjects.id })
				.from(quicksignProjects)
				.where(eq(quicksignProjects.appointmentId, apt.id))
			for (const project of projects) {
				this.notarizedArchive.scheduleArchiveToS3(project.id, { force: true })
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`IEN QuickSign finalize after ENB signing appointment=${apt.id}: ${msg.slice(0, 200)}`
			)
		}
	}

	private async buildStatus(
		apt: typeof appointments.$inferSelect,
		currentUserId: string
	): Promise<MeetingEnbSigningStatus> {
		let workingApt = apt
		const all = await this.loadAllRequests(workingApt.id)

		if (workingApt.enbSigningStatus === "completed" && all.length === 0) {
			const [act] = await db
				.select({ id: registryActs.id })
				.from(registryActs)
				.where(eq(registryActs.appointmentId, workingApt.id))
				.limit(1)
			if (!act) {
				const now = new Date()
				const [healed] = await db
					.update(appointments)
					.set({
						enbSigningStatus: "not_started",
						enbSigningStartedAt: null,
						enbSigningCompletedAt: null,
						enbWitnessInvitesSentAt: null,
						updatedAt: now,
					})
					.where(eq(appointments.id, workingApt.id))
					.returning()
				if (healed) {
					this.log.warn(
						`ENB signing: reset false completion for appointment ${workingApt.id} (no registry act or ENB requests)`
					)
					workingApt = healed
				}
			}
		}

		const requests = workingApt.id === apt.id ? all : await this.loadAllRequests(workingApt.id)
		const signedCount = requests.filter(r => r.status === "signed").length
		const principalEnbComplete = this.principalEnbSigningCompleteFromRequests(requests)
		let myPending = requests.filter(r => r.signerUserId === currentUserId && r.status === "pending")
		if (myPending.some(r => r.signerRole === "witness") && !principalEnbComplete) {
			myPending = []
		}
		return {
			appointmentId: workingApt.id,
			status: workingApt.enbSigningStatus,
			startedAt: workingApt.enbSigningStartedAt?.toISOString() ?? null,
			completedAt: workingApt.enbSigningCompletedAt?.toISOString() ?? null,
			totalRequests: requests.length,
			signedCount,
			pendingCount: requests.length - signedCount,
			myPending,
		}
	}

	private async loadAllRequests(appointmentId: string): Promise<MeetingEnbSignatureRequest[]> {
		const rows = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, appointmentId))
			.orderBy(asc(meetingEnbSignatureRequests.createdAt))

		return rows.map(r => ({
			id: r.id,
			appointmentId: r.appointmentId,
			registryActId: r.registryActId,
			signerUserId: r.signerUserId,
			signerRole: r.signerRole,
			signerName: r.signerName,
			entryNumber: r.entryNumber,
			documentTitle: r.documentTitle,
			status: r.status,
			signatureAcknowledgment: r.signatureAcknowledgment ?? null,
			signatureImageData: r.signatureImageData ?? null,
			signedAt: r.signedAt?.toISOString() ?? null,
		}))
	}

	private async emitSigningUpdate(appointmentId: string, status: MeetingEnbSigningStatus) {
		const payload = {
			appointmentId,
			status: status.status,
			pendingCount: status.pendingCount,
			signedCount: status.signedCount,
		}

		const [apt] = await db
			.select({ clientUserId: appointments.clientUserId, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		const enbSigners = await db
			.select({ signerUserId: meetingEnbSignatureRequests.signerUserId })
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, appointmentId))

		const notifyUserIds = new Set<string>()
		if (apt?.clientUserId) notifyUserIds.add(apt.clientUserId)
		if (apt?.enpUserId) notifyUserIds.add(apt.enpUserId)
		for (const row of enbSigners) notifyUserIds.add(row.signerUserId)

		for (const userId of notifyUserIds) {
			this.events.emitToUser(userId, "session:enb-signing", payload)
		}

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (room) {
			this.events.emitToSession(room.id, "session:enb-signing", payload)
		}
	}

	/**
	 * REN meeting sessions track live signing in `meeting_signature_requests`.
	 * `quicksign_projects` rows here are DocOnChain backing storage for the meeting — not the
	 * standalone IEN QuickSign product queue.
	 */
	private async assertAllMeetingDocumentsSigned(appointmentId: string, enpUserId: string) {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) {
			throw new ORPCError("NOT_FOUND", { message: "Meeting not found" })
		}

		await pruneOrphanAppointmentDocumentLinks(appointmentId)

		const fileObjectIds = await this.resolveNotarizableMeetingDocumentIds(apt, enpUserId)
		if (!fileObjectIds.length) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Add and notarize at least one document before completing notarization",
			})
		}

		for (const fileObjectId of fileObjectIds) {
			if (await isPreSignedMeetingDocument(appointmentId, fileObjectId)) {
				await ensurePreSignedMeetingQuicksignRow(enpUserId, appointmentId, fileObjectId)
				continue
			}

			const signaturesComplete = await this.areMeetingSignaturesComplete(
				appointmentId,
				fileObjectId,
				enpUserId
			)
			if (!signaturesComplete) {
				throw new ORPCError("BAD_REQUEST", {
					message: "All documents must be fully notarized before ENB signing can begin",
				})
			}

			await this.healMeetingDoconchainProjectCompleted(enpUserId, fileObjectId, appointmentId)
		}
	}

	/**
	 * IEN QuickSign appointments may retain quote-payment staging PDFs alongside the QuickSign
	 * file that was actually signed. Only enforce completion on documents that participated in signing.
	 */
	private async resolveNotarizableMeetingDocumentIds(
		apt: typeof appointments.$inferSelect,
		enpUserId: string
	): Promise<string[]> {
		const docs = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, apt.id))

		const fileObjectIds = docs
			.map(d => d.fileObjectId?.trim())
			.filter((id): id is string => Boolean(id))

		if (!this.isIenQuicksignAppointment(apt)) {
			return fileObjectIds
		}

		const relevant = new Set<string>()
		for (const fileObjectId of fileObjectIds) {
			if (await isPreSignedMeetingDocument(apt.id, fileObjectId)) {
				relevant.add(fileObjectId)
				continue
			}

			const sigRows = await db
				.select({ id: meetingSignatureRequests.id })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.documentFileObjectId, fileObjectId)
					)
				)
				.limit(1)
			if (sigRows.length > 0) {
				relevant.add(fileObjectId)
				continue
			}

			const qs = await this.loadMeetingDoconchainProject(enpUserId, fileObjectId, apt.id)
			if (qs) relevant.add(fileObjectId)
		}

		return [...relevant]
	}

	/** Keep DocOnChain project row in sync after REN meeting signing finishes (registry / PDF jobs). */
	private async healMeetingDoconchainProjectCompleted(
		enpUserId: string,
		documentId: string,
		appointmentId: string
	) {
		const qs = await this.loadMeetingDoconchainProject(enpUserId, documentId, appointmentId)
		if (!qs?.id || qs.status === "completed") return

		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({ status: "completed", completedAt: now, updatedAt: now })
			.where(eq(quicksignProjects.id, qs.id))
	}

	private async loadMeetingDoconchainProject(
		enpUserId: string,
		documentId: string,
		appointmentId: string
	) {
		const [byAppointmentDoc] = await db
			.select({ id: quicksignProjects.id, status: quicksignProjects.status })
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.appointmentId, appointmentId),
					eq(quicksignProjects.documentFileObjectId, documentId)
				)
			)
			.limit(1)
		if (byAppointmentDoc) return byAppointmentDoc

		const [byAppointment] = await db
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.appointmentId, appointmentId))
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(1)
		if (byAppointment?.documentFileObjectId === documentId) {
			return { id: byAppointment.id, status: byAppointment.status }
		}

		const [row] = await db
			.select({ id: quicksignProjects.id, status: quicksignProjects.status })
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, enpUserId),
					eq(quicksignProjects.documentFileObjectId, documentId)
				)
			)
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(1)
		return row
	}

	private async areMeetingSignaturesComplete(
		appointmentId: string,
		documentFileObjectId: string,
		enpUserId?: string
	): Promise<boolean> {
		const rows = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId)
				)
			)
		if (rows.length > 0) {
			return rows.every(r => r.status === "signed")
		}
		if (!enpUserId) return false
		const qs = await this.loadMeetingDoconchainProject(
			enpUserId,
			documentFileObjectId,
			appointmentId
		)
		return qs?.status === "completed"
	}

	private async loadAppointmentForMeeting(ctx: QlegalSessionContext | null, meetingId: string) {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, meetingId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Meeting not found" })
		return apt
	}

	private assertAuthenticated(
		ctx: QlegalSessionContext | null
	): asserts ctx is QlegalSessionContext {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}

	private async assertCanParticipateInMeeting(
		ctx: QlegalSessionContext,
		apt: typeof appointments.$inferSelect
	) {
		if (ctx.userId === apt.enpUserId || ctx.userId === apt.clientUserId) return

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, apt.id))
			.limit(1)
		if (!room?.id) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot access this meeting" })
		}

		const [guest] = await db
			.select({ userId: sessionRoomGuests.userId })
			.from(sessionRoomGuests)
			.where(
				and(eq(sessionRoomGuests.sessionRoomId, room.id), eq(sessionRoomGuests.userId, ctx.userId))
			)
			.limit(1)
		if (!guest) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot access this meeting" })
		}
	}

	private isIenQuicksignAppointment(apt: typeof appointments.$inferSelect): boolean {
		return apt.kind === "quicksign" && apt.sessionMode === "in_person"
	}

	/** Hybrid meetings require in_session; IEN QuickSign also allows ended until ENB completes. */
	private enbOperationsAllowed(apt: typeof appointments.$inferSelect): boolean {
		if (apt.status === "in_session") return true
		return (
			this.isIenQuicksignAppointment(apt) &&
			apt.status === "ended" &&
			apt.enbSigningStatus !== "completed"
		)
	}

	private buildEnbSignPageUrl(appointmentId: string): string {
		const base = publicAppUrl().replace(/\/$/, "")
		return `${base}/appointments/${encodeURIComponent(appointmentId)}/enb-sign`
	}

	private formatNotarizationLabel(
		type:
			| "acknowledgment"
			| "jurat"
			| "oath_affirmation"
			| "copy_certification"
			| "signature_witnessing"
			| null
			| undefined
	): string {
		if (!type) return "Notarization"
		return type.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())
	}

	private async loadUserEmails(userIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
		if (!userIds.length) return map
		const rows = await db
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(inArray(users.id, userIds))
		for (const row of rows) {
			const email = row.email?.trim()
			if (email) map.set(row.id, email)
		}
		return map
	}

	private orderEnbSigners<T extends { signerRole: "principal" | "witness" }>(signers: T[]): T[] {
		return [
			...signers.filter(s => s.signerRole === "principal"),
			...signers.filter(s => s.signerRole === "witness"),
		]
	}

	private principalEnbSigningCompleteFromRequests(requests: MeetingEnbSignatureRequest[]): boolean {
		const principals = requests.filter(r => r.signerRole === "principal")
		return principals.length > 0 && principals.every(r => r.status === "signed")
	}

	private async assertPrincipalEnbSignedBeforeWitness(appointmentId: string): Promise<void> {
		const requests = await this.loadAllRequests(appointmentId)
		if (!this.principalEnbSigningCompleteFromRequests(requests)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wait for the principal to sign the notarial book before signing as a witness",
			})
		}
	}

	private async notifyEnbSignersForCurrentTurn(
		apt: typeof appointments.$inferSelect,
		opts?: { forceResend?: boolean }
	): Promise<void> {
		const all = await this.loadAllRequests(apt.id)
		const pending = all.filter(r => r.status === "pending")
		if (!pending.length) return

		const principalPending = pending.filter(r => r.signerRole === "principal")
		let toNotify: MeetingEnbSignatureRequest[]
		if (principalPending.length > 0) {
			toNotify = principalPending
		} else {
			if (!this.principalEnbSigningCompleteFromRequests(all)) return
			toNotify = pending.filter(r => r.signerRole === "witness")
			if (!toNotify.length) return
			if (apt.enbWitnessInvitesSentAt && !opts?.forceResend) return
			const now = new Date()
			await db
				.update(appointments)
				.set({ enbWitnessInvitesSentAt: now, updatedAt: now })
				.where(eq(appointments.id, apt.id))
		}

		const bySigner = new Map<string, MeetingEnbSignatureRequest[]>()
		for (const row of toNotify) {
			const list = bySigner.get(row.signerUserId) ?? []
			list.push(row)
			bySigner.set(row.signerUserId, list)
		}

		const signerIds = [...bySigner.keys()]
		const [names, emails] = await Promise.all([
			this.loadDisplayNames([...signerIds, apt.enpUserId]),
			this.loadUserEmails(signerIds),
		])
		const enpName = names.get(apt.enpUserId) ?? "Your notary"
		const signEnbUrl = this.buildEnbSignPageUrl(apt.id)
		const notarizationTypeLabel = this.formatNotarizationLabel(apt.notarizationType)
		const requiresIenAcknowledgment = requiresNotarialAttestation({
			kind: apt.kind,
			sessionMode: apt.sessionMode,
		})

		for (const [signerUserId, rows] of bySigner) {
			const email = emails.get(signerUserId)
			if (!email) {
				this.log.warn(`ENB invite skipped: no email for signer ${signerUserId}`)
				continue
			}
			const first = rows[0]!
			const recipientName = first.signerName?.trim() || names.get(signerUserId) || "Participant"
			const documentTitle = first.documentTitle?.trim() || "Notarized document"
			const invite = buildEnbSigningInviteEmail({
				recipientName,
				enpName,
				documentTitle,
				extraEntryCount: Math.max(0, rows.length - 1),
				notarizationTypeLabel,
				signEnbUrl,
				requiresIenAcknowledgment,
			})
			await this.email.sendEnbSigningInvite(email, invite)
			this.log.log(
				`ENB signing invite sent to ${email} (${first.signerRole}) appointment=${apt.id}`
			)
		}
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
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, userIds)),
			db
				.select({ id: users.id, name: users.name, email: users.email })
				.from(users)
				.where(inArray(users.id, userIds)),
		])
		for (const u of uRows) {
			const name = u.name?.trim() || u.email?.split("@")[0] || "Participant"
			map.set(u.id, name)
		}
		for (const c of cRows) {
			const name = `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim()
			if (name) map.set(c.userId, name)
		}
		for (const e of eRows) {
			const name = `${e.firstName ?? ""} ${e.lastName ?? ""}`.trim()
			if (name) map.set(e.userId, name)
		}
		return map
	}
}
