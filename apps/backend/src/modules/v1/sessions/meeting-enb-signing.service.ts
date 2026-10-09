import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm"

import {
	enbSignatureAckTextFor,
	formatEnbEntryNumber,
	requiresNotarialAttestation,
	type MeetingEnbSignatureRequest,
	type MeetingEnbSigningStatus,
	type NotarialAttestationActType,
	type SignMeetingEnbEntryInput,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	enpProfiles,
	ienNotarialAttestations,
	meetingEnbSignatureRequests,
	meetingSignatureRequests,
	quicksignProjects,
	registryActs,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { DocumentSigningRegistry } from "@/services/document-signing/document-signing.registry"
import type { DocumentSigningProvider } from "@/services/document-signing/document-signing.types"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { buildEnbSigningInviteEmail } from "@/services/email/enb-signing-invite-email"
import { NotarizedPdfDeliveryService } from "@/services/email/notarized-pdf-delivery.service"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { isUsableImageDataUrl } from "@/common/media/image-data-url"
import { publicAppUrl } from "@/config/env.config"
import { AppointmentsService } from "@/modules/v1/appointments/appointments.service"
import { assertMeetingParticipantAccess } from "@/modules/v1/appointments/lib/meeting-participation"
import { EventsService } from "@/modules/v1/events/events.service"
import { IenAttestationService } from "@/modules/v1/ien-attestation/ien-attestation.service"
import { MessagesService } from "@/modules/v1/messages/messages.service"
import {
	ensurePreSignedMeetingQuicksignRow,
	isPreSignedMeetingDocument,
} from "@/modules/v1/quicksign/lib/pre-signed-meeting-document"
import { isPresenceGateOpenForUser } from "@/modules/v1/sessions/session-presence.service"

// Lazy require breaks the circular value dependency with RegistryService at module load time.
const getRegistryService = () =>
	require("../registry/registry.service")
		.RegistryService as typeof import("../registry/registry.service").RegistryService

const MEETING_FILE_DEDUPE_PREFIX = "qlegal-file:"

/** Brief backoff while DocOnChain propagates signature image URLs after ENP seal. */
const ENB_AUTO_RECORD_RETRY_DELAYS_MS = [0, 2_000, 5_000, 10_000] as const

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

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

/** One ENB signing flow per document — ignore duplicate registry rows for the same file. */
function dedupeRegistryActsByDocumentFile<
	T extends { id: string; description: string | null; createdAt: Date },
>(acts: T[]): T[] {
	const byFile = new Map<string, T>()
	for (const act of acts) {
		const fileId = parseFileObjectIdFromDescription(act.description)
		const key = fileId ?? act.id
		const prev = byFile.get(key)
		if (!prev) {
			byFile.set(key, act)
			continue
		}
		const prevHasDc = prev.description?.includes("qlegal-dc:") ?? false
		const actHasDc = act.description?.includes("qlegal-dc:") ?? false
		if (actHasDc && !prevHasDc) {
			byFile.set(key, act)
			continue
		}
		if (!actHasDc && prevHasDc) continue
		if (act.createdAt >= prev.createdAt) byFile.set(key, act)
	}
	return [...byFile.values()]
}

@Injectable()
export class MeetingEnbSigningService {
	private readonly log = new Logger(MeetingEnbSigningService.name)

	constructor(
		@Inject(forwardRef(() => getRegistryService()))
		private readonly registry: InstanceType<ReturnType<typeof getRegistryService>>,
		private readonly events: EventsService,
		private readonly ienAttestation: IenAttestationService,
		private readonly notarizedArchive: NotarizedPdfArchiveService,
		private readonly notarizedPdfDelivery: NotarizedPdfDeliveryService,
		private readonly dc: DoconchainAdapterService,
		private readonly signing: DocumentSigningRegistry,
		private readonly messages: MessagesService,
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

	async assertReadyToEndSession(appointmentId: string): Promise<void> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })

		if (
			!(await this.isAllDocumentSigningComplete(appointmentId, apt.enpUserId, {
				includeNotary: true,
			}))
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"All assigned signers — including the notary — must finish signing the document before ending the session",
			})
		}

		if (!(await this.isEnbSigningFullyComplete(appointmentId, apt.enpUserId))) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					apt.enbSigningStatus === "active"
						? "All signers must sign the notarial book before you can end the session"
						: "Complete notarization and collect notarial book signatures before ending the session",
			})
		}

		if (apt.enbSigningStatus !== "completed") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					apt.enbSigningStatus === "active"
						? "All signers must sign the notarial book before you can end the session"
						: "Complete notarization and collect ENB signatures before ending the session",
			})
		}
	}

	async startEnbSigning(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingEnbSigningStatus> {
		let apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		if (ctx!.userId !== apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned notary can start ENB signing",
			})
		}
		if ((apt.appointmentPurpose ?? "notarization") === "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Complete notarization is not available for consultation sessions.",
			})
		}
		if (!this.enbOperationsAllowed(apt)) {
			throw new ORPCError("BAD_REQUEST", {
				message: this.isIenQuicksignAppointment(apt)
					? "ENB signing is not available for this notarization"
					: "ENB signing can only start during an active session",
			})
		}

		apt = await this.ensureEnbSigningStillOpen(apt)
		if (apt.enbSigningStatus === "completed") {
			return this.buildStatus(apt, ctx.userId)
		}

		const principalProgress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
		if (principalProgress.assignedPrincipalCount === 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Assign principals as signers on the document before completing notarization",
			})
		}

		const now = new Date()
		const openingEnb = apt.enbSigningStatus === "not_started"

		if (openingEnb) {
			if (principalProgress.documentSignedPrincipalCount === 0) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"At least one principal must finish signing the document before notarial book signing can begin",
				})
			}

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
					allowPartialMeetingSignatures: true,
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
		} else {
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`ENB registry refresh appointment=${apt.id}: ${msg.slice(0, 200)}`)
			}
		}

		await this.createSignatureRequests(apt.id, apt.clientUserId)

		if (openingEnb) {
			const requests = await db
				.select({ id: meetingEnbSignatureRequests.id })
				.from(meetingEnbSignatureRequests)
				.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))

			if (!requests.length) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Notarial book signing could not be started. At least one principal must finish signing the document first.",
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
		const usesDoconchainEnb = await this.appointmentUsesIenLiveDoconchainPrincipalSignature(nextApt)
		if (usesDoconchainEnb) {
			await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(nextApt.id)
			const [afterAuto] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, apt.id))
				.limit(1)
			return this.buildStatus(afterAuto ?? nextApt, ctx.userId)
		}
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

		const isOwnEntry = row.signerUserId === ctx!.userId
		if (!isOwnEntry) {
			throw new ORPCError("FORBIDDEN", { message: "You may only sign your own ENB entry" })
		}
		if (row.status === "signed") {
			const status = await this.buildStatus(apt, ctx.userId)
			return { ok: true, status }
		}

		const acknowledgment = input.signatureAcknowledgment.trim()

		const pendingForUser = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(
				and(
					eq(meetingEnbSignatureRequests.appointmentId, apt.id),
					eq(meetingEnbSignatureRequests.signerUserId, row.signerUserId),
					eq(meetingEnbSignatureRequests.status, "pending")
				)
			)
			.orderBy(asc(meetingEnbSignatureRequests.createdAt))

		const toSign = pendingForUser.length > 0 ? pendingForUser : [row]
		const now = new Date()

		if (
			(await this.pendingEntriesRequirePresence(apt, ctx.userId, toSign)) &&
			!(await isPresenceGateOpenForUser(ctx.userId, apt.id))
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Complete today's liveness and your location check near the ENP before signing the notarial book.",
			})
		}

		for (const pending of toSign) {
			const [pendingAct] = await db
				.select({ description: registryActs.description })
				.from(registryActs)
				.where(eq(registryActs.id, pending.registryActId))
				.limit(1)
			const pendingFileId = parseFileObjectIdFromDescription(pendingAct?.description)
			const useDoconchainForPending = await this.shouldRecordDoconchainPrincipalSignature(
				apt,
				pendingFileId,
				pending.signerRole
			)

			if (pendingFileId) {
				await this.ienAttestation.recordAppointmentAttestationIfRequired(
					ctx,
					apt.id,
					pendingFileId,
					pending.signerRole
				)
			}

			let signatureImageData = input.signatureImageData?.trim() ?? ""
			if (useDoconchainForPending) {
				if (!pendingFileId) {
					throw new ORPCError("BAD_REQUEST", {
						message: "Document reference is missing for this notarial book entry",
					})
				}
				signatureImageData = await this.resolveEsignPrincipalSignatureDataUrl({
					apt,
					documentFileId: pendingFileId,
					signerUserId: pending.signerUserId,
				})
			} else if (!signatureImageData.startsWith("data:image/")) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Signature image is required to sign the notarial book entry",
				})
			}

			await db
				.update(meetingEnbSignatureRequests)
				.set({
					status: "signed",
					signatureAcknowledgment: acknowledgment,
					signatureImageData,
					signedAt: now,
					updatedAt: now,
				})
				.where(eq(meetingEnbSignatureRequests.id, pending.id))
		}

		const [freshApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, apt.id))
			.limit(1)
		if (freshApt) await this.maybeCompleteSigning(freshApt)

		const usesDoconchainEnb =
			freshApt !== null &&
			freshApt !== undefined &&
			(await this.appointmentUsesIenLiveDoconchainPrincipalSignature(freshApt))
		if (!usesDoconchainEnb) {
			try {
				await this.notifyEnbSignersForCurrentTurn(freshApt ?? apt)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`ENB witness invite after sign appointment=${apt.id}: ${msg.slice(0, 200)}`)
			}
		} else if (freshApt) {
			await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(freshApt.id)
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

	/**
	 * When a principal finishes document signing, open or extend ENB signing for that principal
	 * without requiring them to return for a second session.
	 */
	async syncProgressiveEnbAfterDocumentSigning(
		appointmentId: string,
		documentFileObjectId: string
	): Promise<void> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row || !this.enbOperationsAllowed(row)) return

		const apt = await this.ensureEnbSigningStillOpen(row)
		if (apt.enbSigningStatus === "completed") return

		const progress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
		if (progress.documentSignedPrincipalCount === 0) return

		const now = new Date()
		const openingEnb = apt.enbSigningStatus === "not_started"

		if (openingEnb) {
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Progressive ENB registry bootstrap appointment=${appointmentId}: ${msg.slice(0, 200)}`
				)
				return
			}

			const acts = await db
				.select({ id: registryActs.id })
				.from(registryActs)
				.where(eq(registryActs.appointmentId, apt.id))
			if (!acts.length) {
				this.log.warn(
					`Progressive ENB bootstrap appointment=${appointmentId}: no registry acts yet — ENP may retry Complete notarization`
				)
				return
			}

			await db
				.update(appointments)
				.set({
					enbSigningStatus: "active",
					enbSigningStartedAt: now,
					updatedAt: now,
				})
				.where(eq(appointments.id, apt.id))
		} else {
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					onlyFileObjectId: documentFileObjectId,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Progressive ENB registry sync appointment=${appointmentId} doc=${documentFileObjectId}: ${msg.slice(0, 200)}`
				)
			}
		}

		await this.createSignatureRequests(apt.id, apt.clientUserId)

		const usesDoconchainEnb = await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)
		if (usesDoconchainEnb) {
			await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)
		} else {
			try {
				await this.notifyEnbSignersForCurrentTurn(apt)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Progressive ENB invite appointment=${appointmentId}: ${msg.slice(0, 200)}`)
			}
		}

		const [freshApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!freshApt) return

		await this.maybeCompleteSigning(freshApt)
		const status = await this.buildStatus(freshApt, apt.enpUserId)
		await this.emitSigningUpdate(appointmentId, status)
	}

	/**
	 * DocOnChain IEN/REN: once every document signer including the ENP has sealed,
	 * automatically record each principal/witness DocOnChain signature onto pending ENB
	 * rows. Pre-sign IEN attestation is the acknowledgment source — no post-sign checkbox.
	 *
	 * Also safe to call after the appointment ended / ENB was marked completed, to backfill
	 * signatures that a premature finalize previously skipped.
	 */
	/**
	 * Re-capture notarial-book signatures whose stored image is unusable.
	 *
	 * Signatures captured before the DocuSign transport was fixed were written as
	 * corrupted bytes: readable header, noise after it, undrawable. The main
	 * capture loop only visits rows still marked pending, so those rows would show
	 * a broken image in the notarial book forever. This repairs them in place —
	 * only the image is rewritten, never the signature's time or acknowledgment,
	 * because those record what the party actually did and are not ours to restate.
	 */
	private async repairUnusableEnbSignatureImages(
		apt: typeof appointments.$inferSelect
	): Promise<number> {
		const rows = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(
				and(
					eq(meetingEnbSignatureRequests.appointmentId, apt.id),
					eq(meetingEnbSignatureRequests.status, "signed")
				)
			)

		let repaired = 0
		for (const row of rows) {
			if (isUsableImageDataUrl(row.signatureImageData)) continue
			if (row.signerRole !== "principal" && row.signerRole !== "witness") continue

			const [act] = await db
				.select({ description: registryActs.description })
				.from(registryActs)
				.where(eq(registryActs.id, row.registryActId))
				.limit(1)
			const fileId = parseFileObjectIdFromDescription(act?.description)
			if (!fileId) continue

			try {
				const signatureImageData = await this.resolveEsignPrincipalSignatureDataUrl({
					apt,
					documentFileId: fileId,
					signerUserId: row.signerUserId,
				})
				if (!isUsableImageDataUrl(signatureImageData)) continue
				await db
					.update(meetingEnbSignatureRequests)
					.set({ signatureImageData, updatedAt: new Date() })
					.where(eq(meetingEnbSignatureRequests.id, row.id))
				repaired++
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.debug(
					`ENB signature repair skipped appointment=${apt.id} request=${row.id}: ${msg.slice(0, 160)}`
				)
			}
		}

		if (repaired > 0) {
			this.log.log(
				`ENB: repaired ${repaired} unreadable signature image(s) for appointment=${apt.id}`
			)
		}
		return repaired
	}

	async autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId: string): Promise<void> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return
		if (apt.kind === "commission_hearing") return
		if (apt.status !== "in_session" && apt.status !== "ended") return
		if (!(await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt))) return

		// Heal anything already recorded but unreadable before considering new captures.
		await this.repairUnusableEnbSignatureImages(apt)

		const docsComplete = await this.isAllDocumentSigningComplete(apt.id, apt.enpUserId, {
			includeNotary: true,
		})
		if (!docsComplete && apt.status !== "ended") {
			this.log.debug(
				`ENB auto-record deferred appointment=${appointmentId}: waiting for ENP seal / all DocOnChain signatures`
			)
			return
		}

		if (apt.enbSigningStatus === "not_started" || apt.enbSigningStatus === "completed") {
			const progress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
			if (progress.documentSignedPrincipalCount === 0 && apt.status !== "ended") return
			const now = new Date()
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					allowDuringActiveSession: apt.status === "in_session",
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`ENB auto-record registry bootstrap appointment=${appointmentId}: ${msg.slice(0, 200)}`
				)
				if (apt.enbSigningStatus === "not_started") return
			}
			await this.createSignatureRequests(apt.id, apt.clientUserId)
			if (apt.enbSigningStatus === "not_started") {
				await db
					.update(appointments)
					.set({
						enbSigningStatus: "active",
						enbSigningStartedAt: apt.enbSigningStartedAt ?? now,
						updatedAt: now,
					})
					.where(eq(appointments.id, apt.id))
			}
		} else {
			await this.createSignatureRequests(apt.id, apt.clientUserId)
		}

		const pending = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(
				and(
					eq(meetingEnbSignatureRequests.appointmentId, apt.id),
					eq(meetingEnbSignatureRequests.status, "pending")
				)
			)
			.orderBy(asc(meetingEnbSignatureRequests.createdAt))

		if (!pending.length) {
			const [fresh] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, apt.id))
				.limit(1)
			if (fresh) await this.maybeCompleteSigning(fresh)
			return
		}

		// **A party who is present signs their own entry** (`WN-238`).
		//
		// What follows records a principal's or witness's notarial book entry for them:
		// their e-sign signature is fetched from the provider and their acknowledgement is
		// inferred from the attestation they gave before signing the document. During a
		// live session that emptied `myPending` a second or two after the control appeared
		// — reported from a device three times as "the Sign the notarial book button
		// disappeared" — and the entry was filed under their name without them.
		//
		// Reusing the provider signature is right; it is the mark they already made, and
		// asking for a second, different one would put two signatures behind one act. The
		// acknowledgement is the part that is theirs to give, and the register is the last
		// place to infer it.
		//
		// **Still a backstop once the meeting is over.** A session that ended with entries
		// outstanding cannot be reconvened, and an act stranded there is worse than one
		// recorded from what the party already signed. `assertReadyToEndSession` refuses to
		// end a session with a pending entry, so reaching this with `ended` means the
		// meeting was closed some other way — which is exactly when a backstop earns its
		// keep.
		if (apt.status === "in_session") {
			this.log.debug(
				`ENB auto-record held appointment=${appointmentId}: ${pending.length} entr` +
					`${pending.length === 1 ? "y" : "ies"} belong to parties still in the session`
			)
			return
		}

		const now = new Date()
		let recorded = 0
		for (const row of pending) {
			if (row.signerRole !== "principal" && row.signerRole !== "witness") continue

			const [pendingAct] = await db
				.select({ description: registryActs.description })
				.from(registryActs)
				.where(eq(registryActs.id, row.registryActId))
				.limit(1)
			const fileId = parseFileObjectIdFromDescription(pendingAct?.description)
			const useDoconchain = await this.shouldRecordDoconchainPrincipalSignature(
				apt,
				fileId,
				row.signerRole
			)
			if (!useDoconchain || !fileId) continue

			let signatureImageData: string
			try {
				signatureImageData = await this.resolveEsignPrincipalSignatureDataUrl({
					apt,
					documentFileId: fileId,
					signerUserId: row.signerUserId,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`ENB auto-record e-sign signature missing appointment=${appointmentId} request=${row.id}: ${msg.slice(0, 200)}`
				)
				continue
			}

			const acknowledgment = await this.resolveEnbAcknowledgmentFromPreSignAttestation({
				appointmentId: apt.id,
				documentFileId: fileId,
				signerUserId: row.signerUserId,
				signerRole: row.signerRole,
				notarizationType: apt.notarizationType,
			})

			await db
				.update(meetingEnbSignatureRequests)
				.set({
					status: "signed",
					signatureAcknowledgment: acknowledgment,
					signatureImageData,
					signedAt: now,
					updatedAt: now,
				})
				.where(eq(meetingEnbSignatureRequests.id, row.id))
			recorded += 1
		}

		if (recorded > 0) {
			this.log.log(
				`ENB auto-recorded ${recorded} DocOnChain signature(s) onto notarial book appointment=${appointmentId}`
			)
		}

		const [freshApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, apt.id))
			.limit(1)
		if (freshApt) {
			await this.maybeCompleteSigning(freshApt)
			const status = await this.buildStatus(freshApt, apt.enpUserId)
			await this.emitSigningUpdate(appointmentId, status)
		}
	}

	private async resolveEnbAcknowledgmentFromPreSignAttestation(args: {
		appointmentId: string
		documentFileId: string
		signerUserId: string
		signerRole: "principal" | "witness"
		notarizationType:
			| "acknowledgment"
			| "jurat"
			| "oath_affirmation"
			| "copy_certification"
			| "signature_witnessing"
			| null
	}): Promise<string> {
		const [attestation] = await db
			.select({ acknowledgmentText: ienNotarialAttestations.acknowledgmentText })
			.from(ienNotarialAttestations)
			.where(
				and(
					eq(ienNotarialAttestations.appointmentId, args.appointmentId),
					eq(ienNotarialAttestations.documentFileObjectId, args.documentFileId),
					eq(ienNotarialAttestations.userId, args.signerUserId),
					eq(ienNotarialAttestations.role, args.signerRole)
				)
			)
			.orderBy(desc(ienNotarialAttestations.confirmedAt))
			.limit(1)

		const fromAttestation = attestation?.acknowledgmentText?.trim()
		if (fromAttestation) return fromAttestation

		const actType = (args.notarizationType ?? "acknowledgment") as NotarialAttestationActType
		return enbSignatureAckTextFor({
			notarizationType: actType,
			role: args.signerRole,
		})
	}

	private async createSignatureRequests(appointmentId: string, fallbackClientUserId: string) {
		const [aptRow] = await db
			.select({ enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!aptRow) return

		const progress = await this.countPrincipalProgress(appointmentId, aptRow.enpUserId)
		const eligibleSignerIds = new Set(progress.fullyDocumentSignedUserIds)

		const acts = dedupeRegistryActsByDocumentFile(
			await db
				.select()
				.from(registryActs)
				.where(eq(registryActs.appointmentId, appointmentId))
				.orderBy(asc(registryActs.createdAt))
		)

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
							status: meetingSignatureRequests.status,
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
			{ signerUserId: string; signerRole: "principal" | "witness"; status: string }[]
		>()
		for (const r of signerRows) {
			const role = r.signerRole === "witness" ? "witness" : "principal"
			const list = signersByFile.get(r.documentFileObjectId) ?? []
			if (!list.some(p => p.signerUserId === r.signerUserId)) {
				list.push({ signerUserId: r.signerUserId, signerRole: role, status: r.status })
			}
			signersByFile.set(r.documentFileObjectId, list)
		}

		const userIds = new Set<string>()
		for (const act of acts) {
			const fileId = parseFileObjectIdFromDescription(act.description)
			const allSigners = fileId ? (signersByFile.get(fileId) ?? []) : []
			for (const s of allSigners.filter(s => s.status === "signed")) {
				userIds.add(s.signerUserId)
			}
		}
		const names = await this.loadDisplayNames([...userIds])
		const now = new Date()

		for (const act of acts) {
			const fileId = parseFileObjectIdFromDescription(act.description)
			const allSigners = fileId
				? (signersByFile.get(fileId) ?? [
						{
							signerUserId: fallbackClientUserId,
							signerRole: "principal" as const,
							status: "pending",
						},
					])
				: [
						{
							signerUserId: fallbackClientUserId,
							signerRole: "principal" as const,
							status: "pending",
						},
					]
			const signers = allSigners.filter(
				s => s.status === "signed" && eligibleSignerIds.has(s.signerUserId)
			)
			if (!signers.length) continue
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
		apt = await this.ensureEnbSigningStillOpen(apt)
		if (apt.enbSigningStatus === "completed") return

		const rows = await db
			.select({ status: meetingEnbSignatureRequests.status })
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))

		const docsCompleteIncludingNotary = await this.isAllDocumentSigningComplete(
			apt.id,
			apt.enpUserId,
			{ includeNotary: true }
		)
		const usesDoconchainEnb = await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)

		if (!rows.length) {
			if (apt.enbSigningStatus === "active") {
				if (usesDoconchainEnb && docsCompleteIncludingNotary) {
					// **Open the entry; do not sign it for them** (`WN-236`). This created the
					// ENB rows and published the book in the same breath, so the control
					// appeared for one poll and vanished — reported from a device as "it shows
					// after all signers signed but disappears after a couple of seconds".
					//
					// Nothing about this path removes the principal from the act. It only means
					// the signature is the one they already made with the provider rather than a
					// second, different mark — which is what `ienLiveUsesDoconchainPrincipalSignature`
					// tells the sheet, and why it drops the drawing pad and asks for a tick
					// instead. The acknowledgement is still theirs to give, and the notarial
					// register is the one place it cannot be given on their behalf.
					await this.createSignatureRequests(apt.id, apt.clientUserId)
					return
				}
				this.log.warn(
					`ENB signing: appointment ${apt.id} is active but has no signature requests — not auto-completing`
				)
				return
			}
			const progress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
			if (progress.assignedPrincipalCount > 0) return
			if (progress.documentSignedPrincipalCount > 0) return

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
		// **A pending row is a person, not a lag** (`WN-236`). This published the book while
		// entries were still outstanding, which closed the act over an acknowledgement
		// nobody had given. The bypass it used belongs one step further down, where every
		// row *is* signed and only the signature images are behind — that is the fetch lag
		// the comment was written about, and it is still honoured there.
		if (!allSigned) return

		const fullyComplete = await this.isEnbSigningFullyComplete(apt.id, apt.enpUserId)
		if (!fullyComplete && !(usesDoconchainEnb && docsCompleteIncludingNotary)) return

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

	/**
	 * IEN DocOnChain: after the last document signature (ENP seal), fill reserved stamp acts,
	 * end the appointment so acts appear in the notarial book, and best-effort record DocOnChain
	 * ENB signature images (from document signing — no separate ENB signing step).
	 */
	async finalizeDoconchainIenAfterEnpSeal(appointmentId: string): Promise<void> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return
		if (apt.kind !== "quicksign" || apt.sessionMode !== "in_person") return
		if (!(await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt))) return

		// Already in the notarial book — only backfill ENB signature images, skip heavy re-sync.
		if (apt.status === "ended") {
			await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)
			return
		}

		const docsComplete = await this.isAllDocumentSigningComplete(apt.id, apt.enpUserId, {
			includeNotary: true,
		})
		if (!docsComplete) return

		const now = new Date()
		try {
			await this.registry.syncActsFromEndedMeeting({
				appointmentId: apt.id,
				enpUserId: apt.enpUserId,
				meetingEndedAt: now,
				allowDuringActiveSession: true,
				allowWhenMeetingSignaturesComplete: true,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`IEN seal registry sync appointment=${appointmentId}: ${msg.slice(0, 200)}`)
		}

		await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)

		const [fresh] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!fresh) return

		if (fresh.enbSigningStatus !== "completed") {
			await db
				.update(appointments)
				.set({
					enbSigningStatus: "completed",
					enbSigningCompletedAt: fresh.enbSigningCompletedAt ?? now,
					updatedAt: now,
				})
				.where(eq(appointments.id, appointmentId))
		}

		const [after] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (after) {
			await this.finalizeIenQuicksignIfReady({
				...after,
				enbSigningStatus: "completed",
				enbSigningCompletedAt: after.enbSigningCompletedAt ?? now,
			})
		}

		void this.continueDoconchainEnbSignatureBackfill(appointmentId).catch(e => {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`IEN ENB signature backfill appointment=${appointmentId}: ${msg.slice(0, 200)}`)
		})
	}

	/**
	 * IEN QuickSign notarial-book gate. Live IEN publishes once every document is signed and
	 * ENP-sealed; pre-signed IEN also waits until every principal/witness signed the ENB.
	 */
	async resolveIenNotarialBookReadiness(
		appointmentId: string
	): Promise<{ ready: boolean; reason: string | null }> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return { ready: false, reason: "Appointment not found." }

		const docsSealed = await this.isAllDocumentSigningComplete(apt.id, apt.enpUserId, {
			includeNotary: true,
		})
		if (!docsSealed) {
			return {
				ready: false,
				reason: "Waiting for every document signature and the ENP seal to be recorded.",
			}
		}

		if (await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)) {
			return { ready: true, reason: null }
		}

		const enbRows = await db
			.select({ status: meetingEnbSignatureRequests.status })
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))
		const pending = enbRows.filter(r => r.status !== "signed").length
		if (enbRows.length === 0 || pending > 0) {
			return {
				ready: false,
				reason:
					enbRows.length === 0
						? "Waiting for principals and witnesses to sign the notarial book."
						: `Waiting for ${pending} notarial book ${pending === 1 ? "signature" : "signatures"} from principals/witnesses.`,
			}
		}
		return { ready: true, reason: null }
	}

	private async continueDoconchainEnbSignatureBackfill(appointmentId: string): Promise<void> {
		for (const delay of ENB_AUTO_RECORD_RETRY_DELAYS_MS) {
			if (delay > 0) await sleep(delay)
			await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)
			const [apt] = await db
				.select({ enpUserId: appointments.enpUserId })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (!apt) return
			if (await this.isEnbSigningFullyComplete(appointmentId, apt.enpUserId)) return
		}
	}

	private async finalizeIenQuicksignIfReady(apt: typeof appointments.$inferSelect): Promise<void> {
		if (apt.kind !== "quicksign" || apt.sessionMode !== "in_person") return
		try {
			const now = new Date()
			const docs = await db
				.select({ fileObjectId: appointmentDocuments.fileObjectId })
				.from(appointmentDocuments)
				.where(eq(appointmentDocuments.appointmentId, apt.id))
			for (const doc of docs) {
				if (!doc.fileObjectId) continue
				await db
					.update(quicksignProjects)
					.set({ appointmentId: apt.id, updatedAt: now })
					.where(
						and(
							eq(quicksignProjects.enpUserId, apt.enpUserId),
							eq(quicksignProjects.documentFileObjectId, doc.fileObjectId),
							isNull(quicksignProjects.appointmentId)
						)
					)
			}

			await this.registry.syncActsFromEndedMeeting({
				appointmentId: apt.id,
				enpUserId: apt.enpUserId,
				meetingEndedAt: now,
				allowDuringActiveSession: true,
				allowWhenMeetingSignaturesComplete: true,
			})
			await this.appointments.completeIenQuicksignAppointmentForNotarialBook(apt.id, apt.enpUserId)
			const fileIds = docs.map(d => d.fileObjectId).filter(Boolean)
			const projects =
				fileIds.length > 0
					? await db
							.select({
								id: quicksignProjects.id,
								notarizedPdfEmailedAt: quicksignProjects.notarizedPdfEmailedAt,
							})
							.from(quicksignProjects)
							.where(
								and(
									eq(quicksignProjects.enpUserId, apt.enpUserId),
									inArray(quicksignProjects.documentFileObjectId, fileIds)
								)
							)
					: []
			for (const project of projects) {
				this.notarizedArchive.scheduleArchiveToS3(project.id, { force: true })
				if (!project.notarizedPdfEmailedAt) {
					this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(project.id)
				}
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`IEN QuickSign finalize after ENP seal appointment=${apt.id}: ${msg.slice(0, 200)}`
			)
		}
	}

	private async buildStatus(
		apt: typeof appointments.$inferSelect,
		currentUserId: string
	): Promise<MeetingEnbSigningStatus> {
		let workingApt = await this.ensureEnbSigningStillOpen(apt)

		// Heal sessions stuck on "active" after all party ENB rows are signed (e.g. prior notary deadlock).
		if (workingApt.enbSigningStatus === "active") {
			await this.maybeCompleteSigning(workingApt)
			const [refreshed] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, workingApt.id))
				.limit(1)
			if (refreshed) workingApt = refreshed
		}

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
		let myPending = requests.filter(r => r.signerUserId === currentUserId && r.status === "pending")
		const userDocComplete = await this.hasUserCompletedAllDocumentSignatures(
			workingApt.id,
			currentUserId,
			workingApt.enpUserId
		)
		// **The book opens only once the act is fully signed** (`WN-233`). This was gated on
		// the signer's own signatures alone, so the control appeared the instant a party
		// signed and while the notary still had the document open — read from a device as
		// "the Sign the notarial book button shows already".
		//
		// The order it replaces was a deliberate one, and the trade is worth stating: a
		// party now waits for the notary rather than the other way round, so a session
		// abandoned before the notary seals leaves the book entry unsigned. That is
		// acceptable here and was not before, because this is a live session — every party
		// is present for the act, so "wait for the notary" is a wait of seconds with
		// everyone still on the call.
		const everyoneDocComplete = await this.isAllDocumentSigningComplete(
			workingApt.id,
			workingApt.enpUserId,
			{ includeNotary: true, requireEveryDocumentRequested: true }
		)
		if (!userDocComplete || !everyoneDocComplete) {
			myPending = []
		}

		const principalProgress = await this.countPrincipalProgress(workingApt.id, workingApt.enpUserId)
		const enbSignedPrincipalCount = await this.countEnbSignedPrincipalCount(
			workingApt.id,
			workingApt.enpUserId,
			principalProgress
		)
		const canEndSession = await this.isEnbSigningFullyComplete(workingApt.id, workingApt.enpUserId)
		const ienLiveUsesDoconchainPrincipalSignature =
			await this.appointmentUsesIenLiveDoconchainPrincipalSignature(workingApt)
		const myPendingRequiresPresence = await this.pendingEntriesRequirePresence(
			workingApt,
			currentUserId,
			myPending
		)

		return {
			appointmentId: workingApt.id,
			status: workingApt.enbSigningStatus,
			startedAt: workingApt.enbSigningStartedAt?.toISOString() ?? null,
			completedAt: workingApt.enbSigningCompletedAt?.toISOString() ?? null,
			totalRequests: requests.length,
			signedCount,
			pendingCount: requests.length - signedCount,
			assignedPrincipalCount: principalProgress.assignedPrincipalCount,
			documentSignedPrincipalCount: principalProgress.documentSignedPrincipalCount,
			enbSignedPrincipalCount,
			canStartEnbSigning: principalProgress.documentSignedPrincipalCount > 0,
			canEndSession,
			myPending,
			ienLiveUsesDoconchainPrincipalSignature,
			myPendingRequiresPresence,
		}
	}

	/**
	 * Pre-signed IEN in-person: parties pass liveness + location near the ENP before signing ENB.
	 * Parties who already attested (with that check) before the ENP sealed are not asked again.
	 */
	private async pendingEntriesRequirePresence(
		apt: typeof appointments.$inferSelect,
		userId: string,
		pending: { registryActId: string }[]
	): Promise<boolean> {
		if (!pending.length || apt.kind !== "quicksign" || apt.sessionMode !== "in_person") {
			return false
		}
		for (const row of pending) {
			const [act] = await db
				.select({ description: registryActs.description })
				.from(registryActs)
				.where(eq(registryActs.id, row.registryActId))
				.limit(1)
			const fileId = parseFileObjectIdFromDescription(act?.description)
			if (!fileId || !(await isPreSignedMeetingDocument(apt.id, fileId))) continue
			const qs = await this.loadMeetingDoconchainProject(apt.enpUserId, fileId, apt.id)
			if (!qs) return true
			const [attested] = await db
				.select({ id: ienNotarialAttestations.id })
				.from(ienNotarialAttestations)
				.where(
					and(
						eq(ienNotarialAttestations.quicksignProjectId, qs.id),
						eq(ienNotarialAttestations.userId, userId)
					)
				)
				.limit(1)
			if (!attested) return true
		}
		return false
	}

	private async hasUserCompletedAllDocumentSignatures(
		appointmentId: string,
		userId: string,
		enpUserId: string
	): Promise<boolean> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return false

		const fileObjectIds = await this.resolveNotarizableMeetingDocumentIds(apt, enpUserId)
		if (!fileObjectIds.length) return false

		const rows = await db
			.select({
				status: meetingSignatureRequests.status,
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.signerUserId, userId),
					inArray(meetingSignatureRequests.documentFileObjectId, fileObjectIds)
				)
			)

		if (!rows.length) return false
		if (!rows.every(r => r.status === "signed")) return false

		// **A document nobody has been asked to sign yet is a document still to come**
		// (`WN-228`). Signature rows exist only once a document's envelope has been sent, so
		// "every row I have is signed" is not "I have signed everything" — in a session whose
		// documents are plotted one at a time, finishing the first made this true while the
		// second had not been sent. This answer opens the signer's notarial book entry, and a
		// book entry opened against half an act is the wrong half.
		const requested = await db
			.selectDistinct({ documentFileObjectId: meetingSignatureRequests.documentFileObjectId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					inArray(meetingSignatureRequests.documentFileObjectId, fileObjectIds)
				)
			)
		return requested.length === fileObjectIds.length
	}

	/**
	 * Document signatures for ENB / party-completion checks.
	 * Exclude the notary by default. DocOnChain IEN/REN auto-records ENB after the ENP seals
	 * (callers pass includeNotary: true for that path).
	 */
	private async isAllDocumentSigningComplete(
		appointmentId: string,
		enpUserId: string,
		opts?: { includeNotary?: boolean; requireEveryDocumentRequested?: boolean }
	): Promise<boolean> {
		const includeNotary = opts?.includeNotary === true
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return false

		const fileObjectIds = await this.resolveNotarizableMeetingDocumentIds(apt, enpUserId)
		if (!fileObjectIds.length) return false

		const rows = await db
			.select({
				status: meetingSignatureRequests.status,
				signerRole: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					inArray(meetingSignatureRequests.documentFileObjectId, fileObjectIds)
				)
			)

		const relevant = includeNotary ? rows : rows.filter(r => r.signerRole !== "notary")
		if (!relevant.length) return false
		if (!relevant.every(r => r.status === "signed")) return false
		if (opts?.requireEveryDocumentRequested !== true) return true

		// **A document nobody has been asked to sign yet is a document still to come**
		// (`WN-228`, `WN-233`). The rule `hasUserCompletedAllDocumentSignatures` already
		// applies to one signer, and it holds just as well for all of them: rows exist only
		// once an envelope has been sent, so "every row is signed" is not "everyone has
		// signed everything". In a session whose documents are plotted one at a time, the
		// first finishing made this true while the second had not been sent.
		//
		// Off by default, and asked for only by the book-entry gate: the DocOnChain
		// auto-completion callers read this predicate to decide the act is done, and a
		// stricter answer there would change when the book publishes rather than when the
		// button appears.
		const requested = await db
			.selectDistinct({ documentFileObjectId: meetingSignatureRequests.documentFileObjectId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					inArray(meetingSignatureRequests.documentFileObjectId, fileObjectIds)
				)
			)
		return requested.length === fileObjectIds.length
	}

	private async countPrincipalProgress(
		appointmentId: string,
		enpUserId: string
	): Promise<{
		assignedPrincipalCount: number
		documentSignedPrincipalCount: number
		fullyDocumentSignedUserIds: string[]
		fullyDocumentSignedPrincipalUserIds: string[]
		fullyDocumentSignedWitnessUserIds: string[]
		allPrincipalsDocumentComplete: boolean
	}> {
		const empty = {
			assignedPrincipalCount: 0,
			documentSignedPrincipalCount: 0,
			fullyDocumentSignedUserIds: [] as string[],
			fullyDocumentSignedPrincipalUserIds: [] as string[],
			fullyDocumentSignedWitnessUserIds: [] as string[],
			allPrincipalsDocumentComplete: false,
		}
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return empty

		const notarizableIds = await this.resolveNotarizableMeetingDocumentIds(apt, enpUserId)
		const fileObjectIds = await this.filterPreSignedDocumentsAwaitingEnpSeal(apt, notarizableIds)
		if (!fileObjectIds.length) return empty

		const rows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					inArray(meetingSignatureRequests.documentFileObjectId, fileObjectIds),
					inArray(meetingSignatureRequests.signerRole, ["principal", "witness"])
				)
			)

		const byUser = new Map<
			string,
			{ assigned: number; signed: number; role: "principal" | "witness" }
		>()
		for (const row of rows) {
			const userId = row.signerUserId?.trim()
			if (!userId) continue
			const role = row.signerRole === "witness" ? "witness" : "principal"
			const entry = byUser.get(userId) ?? { assigned: 0, signed: 0, role }
			entry.assigned += 1
			if (row.status === "signed") entry.signed += 1
			entry.role = role
			byUser.set(userId, entry)
		}

		const fullyDocumentSignedUserIds: string[] = []
		const fullyDocumentSignedPrincipalUserIds: string[] = []
		const fullyDocumentSignedWitnessUserIds: string[] = []
		let assignedPrincipalCount = 0
		let principalsFullyDone = 0

		for (const [userId, counts] of byUser) {
			const fullyDone = counts.assigned > 0 && counts.signed === counts.assigned
			if (counts.role === "principal") {
				assignedPrincipalCount += 1
				if (fullyDone) {
					principalsFullyDone += 1
					fullyDocumentSignedPrincipalUserIds.push(userId)
					fullyDocumentSignedUserIds.push(userId)
				}
			} else if (fullyDone) {
				fullyDocumentSignedWitnessUserIds.push(userId)
				fullyDocumentSignedUserIds.push(userId)
			}
		}

		return {
			assignedPrincipalCount,
			documentSignedPrincipalCount: principalsFullyDone,
			fullyDocumentSignedUserIds,
			fullyDocumentSignedPrincipalUserIds,
			fullyDocumentSignedWitnessUserIds,
			allPrincipalsDocumentComplete:
				assignedPrincipalCount > 0 && principalsFullyDone === assignedPrincipalCount,
		}
	}

	/**
	 * Pre-signed IEN: principals/witnesses are marked signed up front, but ENB only opens once the
	 * ENP has sealed that document — drop pre-signed documents whose notary row is not signed yet.
	 */
	private async filterPreSignedDocumentsAwaitingEnpSeal(
		apt: typeof appointments.$inferSelect,
		fileObjectIds: string[]
	): Promise<string[]> {
		const kept: string[] = []
		for (const fileObjectId of fileObjectIds) {
			const qs = await this.loadMeetingDoconchainProject(apt.enpUserId, fileObjectId, apt.id)
			const preSigned =
				qs?.signingMode === "pre_signed" || (await isPreSignedMeetingDocument(apt.id, fileObjectId))
			if (!preSigned) {
				kept.push(fileObjectId)
				continue
			}
			const [notaryRow] = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.documentFileObjectId, fileObjectId),
						eq(meetingSignatureRequests.signerRole, "notary")
					)
				)
				.limit(1)
			if (notaryRow?.status === "signed") kept.push(fileObjectId)
		}
		return kept
	}

	private async countEnbSignedPrincipalCount(
		appointmentId: string,
		enpUserId: string,
		principalProgress?: {
			assignedPrincipalCount: number
			documentSignedPrincipalCount: number
			fullyDocumentSignedUserIds: string[]
			fullyDocumentSignedPrincipalUserIds: string[]
			fullyDocumentSignedWitnessUserIds: string[]
			allPrincipalsDocumentComplete: boolean
		}
	): Promise<number> {
		const progress =
			principalProgress ?? (await this.countPrincipalProgress(appointmentId, enpUserId))
		const principalIds = progress.fullyDocumentSignedPrincipalUserIds
		if (!principalIds.length) return 0

		const enbRows = await db
			.select({
				signerUserId: meetingEnbSignatureRequests.signerUserId,
				signerRole: meetingEnbSignatureRequests.signerRole,
				status: meetingEnbSignatureRequests.status,
			})
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, appointmentId))

		let count = 0
		for (const userId of principalIds) {
			const enbForUser = enbRows.filter(
				r => r.signerUserId === userId && r.signerRole === "principal"
			)
			if (enbForUser.length > 0 && enbForUser.every(r => r.status === "signed")) {
				count += 1
			}
		}
		return count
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

	/** ENB completes only when every assigned principal finished document + notarial book signing. */
	private async isEnbSigningFullyComplete(
		appointmentId: string,
		enpUserId: string
	): Promise<boolean> {
		const progress = await this.countPrincipalProgress(appointmentId, enpUserId)
		if (progress.assignedPrincipalCount === 0) return false
		if (progress.documentSignedPrincipalCount < progress.assignedPrincipalCount) return false

		if (!(await this.isAllDocumentSigningComplete(appointmentId, enpUserId))) return false

		const enbRows = await db
			.select({
				signerUserId: meetingEnbSignatureRequests.signerUserId,
				signerRole: meetingEnbSignatureRequests.signerRole,
				status: meetingEnbSignatureRequests.status,
			})
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, appointmentId))

		if (!enbRows.length || !enbRows.every(r => r.status === "signed")) return false

		for (const userId of progress.fullyDocumentSignedUserIds) {
			const enbForUser = enbRows.filter(r => r.signerUserId === userId)
			if (!enbForUser.length || !enbForUser.every(r => r.status === "signed")) return false
		}

		return true
	}

	/**
	 * Re-open ENB when the session was marked complete but more signers were added or still
	 * need document / notarial book signatures (staggered principal joining).
	 */
	private async ensureEnbSigningStillOpen(
		apt: typeof appointments.$inferSelect
	): Promise<typeof appointments.$inferSelect> {
		if (apt.enbSigningStatus !== "completed") return apt

		const fullyComplete = await this.isEnbSigningFullyComplete(apt.id, apt.enpUserId)
		if (fullyComplete) return apt

		const now = new Date()
		const [reopened] = await db
			.update(appointments)
			.set({
				enbSigningStatus: "active",
				enbSigningCompletedAt: null,
				enbWitnessInvitesSentAt: null,
				updatedAt: now,
			})
			.where(eq(appointments.id, apt.id))
			.returning()

		if (reopened) {
			this.log.warn(
				`ENB signing: reopened appointment ${apt.id} — additional signers still need notarial book signatures`
			)
			return reopened
		}

		return apt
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
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
			})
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
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.appointmentId, appointmentId))
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(1)
		if (byAppointment?.documentFileObjectId === documentId) {
			return {
				id: byAppointment.id,
				status: byAppointment.status,
				signingMode: byAppointment.signingMode,
				doconchainProjectUuid: byAppointment.doconchainProjectUuid,
			}
		}

		const [row] = await db
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
			})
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

	/**
	 * IEN/REN live meetings: ENB records the signature already applied on DocOnChain.
	 * Pre-signed IEN/REN are excluded — parties never sign on DocOnChain, so they use the in-app pad.
	 * Commission hearings are excluded.
	 */
	private async shouldRecordDoconchainPrincipalSignature(
		apt: typeof appointments.$inferSelect,
		documentFileId: string | null,
		signerRole: "principal" | "witness"
	): Promise<boolean> {
		if (signerRole !== "principal" && signerRole !== "witness") return false
		if (!documentFileId) return false
		if (apt.kind === "commission_hearing") return false
		if (
			apt.sessionMode !== "in_person" &&
			apt.sessionMode !== "remote" &&
			apt.sessionMode !== "hybrid"
		) {
			return false
		}
		// Pre-signed: ENP-only on DocOnChain — principals/witnesses draw on the ENB pad.
		if (await isPreSignedMeetingDocument(apt.id, documentFileId)) return false
		const qs = await this.loadMeetingDoconchainProject(apt.enpUserId, documentFileId, apt.id)
		if (qs?.signingMode === "pre_signed") return false
		return Boolean(qs?.doconchainProjectUuid?.trim())
	}

	/** True when this meeting uses DocOnChain signatures for ENB (IEN/REN live only — not pre-signed). */
	private async appointmentUsesIenLiveDoconchainPrincipalSignature(
		apt: typeof appointments.$inferSelect
	): Promise<boolean> {
		if (apt.kind === "commission_hearing") return false
		if (
			apt.sessionMode !== "in_person" &&
			apt.sessionMode !== "remote" &&
			apt.sessionMode !== "hybrid"
		) {
			return false
		}
		const fileObjectIds = await this.resolveNotarizableMeetingDocumentIds(apt, apt.enpUserId)
		for (const fileObjectId of fileObjectIds) {
			if (await this.shouldRecordDoconchainPrincipalSignature(apt, fileObjectId, "principal")) {
				return true
			}
			if (await this.shouldRecordDoconchainPrincipalSignature(apt, fileObjectId, "witness")) {
				return true
			}
		}
		return false
	}

	private async resolveEsignPrincipalSignatureDataUrl(args: {
		apt: typeof appointments.$inferSelect
		documentFileId: string
		signerUserId: string
	}): Promise<string> {
		const qs = await this.loadMeetingDoconchainProject(
			args.apt.enpUserId,
			args.documentFileId,
			args.apt.id
		)
		const projectUuid = qs?.doconchainProjectUuid?.trim()
		if (!projectUuid) {
			throw new ORPCError("BAD_REQUEST", {
				message: "E-sign project is missing for this document — cannot record the ENB signature",
			})
		}

		const emails = await this.loadUserEmails([args.signerUserId])
		const signerEmail = emails.get(args.signerUserId)?.trim().toLowerCase()
		if (!signerEmail) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer email is required to match their e-sign signature",
			})
		}

		// DS-PRV-2: ask the active provider rather than branching on which vendor it is.
		// The happy path costs exactly what it did before — one provider call — and the
		// state read below happens only when there is already an error to explain.
		const [enp] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, args.apt.enpUserId))
			.limit(1)
		const enpEmail = enp?.email?.trim()
		if (!enpEmail) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Notary account email is required to fetch the e-sign signature",
			})
		}

		const provider = this.signing.resolve({ signingMode: qs?.signingMode })
		const ctx = { enpUserId: args.apt.enpUserId, enpEmail }

		if (!provider.capabilities.signatureImage) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"The configured e-sign provider cannot supply signature images, which the notarial book requires.",
			})
		}

		const dataUrl = await provider.fetchSignatureImage({
			ctx,
			vendorDocumentId: projectUuid,
			party: { email: signerEmail, qlegalUserId: args.signerUserId },
		})

		if (!dataUrl || dataUrl.length < 32) {
			// Only now spend a read to say *why* — so the specific diagnostics the
			// DocOnChain path gave are preserved, and DocuSign gains them.
			throw await this.explainMissingSignature({ provider, ctx, projectUuid, signerEmail })
		}
		if (dataUrl.length > 600_000) {
			throw new ORPCError("BAD_REQUEST", {
				message: "The signature image is too large to store in the notarial book",
			})
		}

		this.log.log(
			`ENB: recorded ${provider.id} signature for ${args.signerUserId} appointment=${args.apt.id}`
		)
		return dataUrl
	}

	/**
	 * Turn "no signature image" into the most specific message the provider's state
	 * supports. Runs only on the failure path, so it adds no cost to a successful
	 * notarial-book entry.
	 */
	private async explainMissingSignature(args: {
		provider: DocumentSigningProvider
		ctx: { enpUserId: string; enpEmail: string }
		projectUuid: string
		signerEmail: string
	}): Promise<ORPCError<string, unknown>> {
		const generic = new ORPCError("BAD_REQUEST", {
			message:
				"There is no signature image for this party yet. Ask them to finish signing the document, then try again.",
		})
		try {
			const state = await args.provider.getState({
				ctx: args.ctx,
				vendorDocumentId: args.projectUuid,
			})
			const party = state.parties.find(p => p.email === args.signerEmail)
			if (!party) {
				return new ORPCError("BAD_REQUEST", {
					message:
						"This party was not found among the signers for this document. They must sign it before the notarial book can be confirmed.",
				})
			}
			if (party.status !== "completed") {
				return new ORPCError("BAD_REQUEST", {
					message:
						"This party must finish signing the document before confirming the notarial book",
				})
			}
			return generic
		} catch {
			// The diagnostic read is best-effort; never let it mask the real failure.
			return generic
		}
	}

	/**
	 * DS-PRV-2: the DocOnChain-specific signature fetch that lived here is now
	 * DoconchainSigningAdapter.fetchSignatureImage — the provider path is preserved,
	 * not deleted, and resolveEsignPrincipalSignatureDataUrl reaches it through the
	 * interface like every other vendor.
	 */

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
		await assertMeetingParticipantAccess(ctx, apt)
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

	/**
	 * Email / Messages ENB acknowledgments to every pending signer who already finished their
	 * assigned document signatures. Skipped for IEN/REN live DocOnChain — those ENB rows
	 * auto-record when the ENP seals (pre-sign attestation is the acknowledgment).
	 * Pre-signed IEN/REN still receive pad invites.
	 */
	private async notifyEnbSignersForCurrentTurn(
		apt: typeof appointments.$inferSelect,
		opts?: { forceResend?: boolean }
	): Promise<void> {
		if (await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)) {
			this.log.debug(`ENB invite skipped for DocOnChain auto-record appointment=${apt.id}`)
			return
		}

		const all = await this.loadAllRequests(apt.id)
		const pending = all.filter(r => r.status === "pending")
		if (!pending.length) return

		const progress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
		const eligibleIds = new Set(progress.fullyDocumentSignedUserIds)
		let toNotify = pending.filter(r => eligibleIds.has(r.signerUserId))
		if (!toNotify.length) return

		const witnessPending = toNotify.filter(r => r.signerRole === "witness")
		if (witnessPending.length > 0 && apt.enbWitnessInvitesSentAt && !opts?.forceResend) {
			const pendingWitnessRows = await db
				.select({
					createdAt: meetingEnbSignatureRequests.createdAt,
				})
				.from(meetingEnbSignatureRequests)
				.where(
					and(
						eq(meetingEnbSignatureRequests.appointmentId, apt.id),
						eq(meetingEnbSignatureRequests.signerRole, "witness"),
						eq(meetingEnbSignatureRequests.status, "pending")
					)
				)
			const hasNewWitnessRows = pendingWitnessRows.some(
				r => r.createdAt > apt.enbWitnessInvitesSentAt!
			)
			if (!hasNewWitnessRows) {
				toNotify = toNotify.filter(r => r.signerRole !== "witness")
			}
		}
		if (!toNotify.length) return

		if (toNotify.some(r => r.signerRole === "witness")) {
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
		const usesDoconchainPrincipalSignature =
			await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)

		for (const [signerUserId, rows] of bySigner) {
			const first = rows[0]!
			const recipientName = first.signerName?.trim() || names.get(signerUserId) || "Participant"
			const documentTitle = first.documentTitle?.trim() || "Notarized document"
			const email = emails.get(signerUserId)

			if (email) {
				const invite = buildEnbSigningInviteEmail({
					recipientName,
					enpName,
					documentTitle,
					extraEntryCount: Math.max(0, rows.length - 1),
					notarizationTypeLabel,
					signEnbUrl,
					requiresIenAcknowledgment,
					usesDoconchainPrincipalSignature:
						usesDoconchainPrincipalSignature &&
						(first.signerRole === "principal" || first.signerRole === "witness"),
				})
				await this.email.sendEnbSigningInvite(email, invite)
				this.log.log(
					`ENB signing invite emailed to ${email} (${first.signerRole}) appointment=${apt.id}`
				)
			} else {
				this.log.warn(`ENB email invite skipped: no email for signer ${signerUserId}`)
			}

			// In-app Messages: ENP → principal/witness with the same acknowledgment link.
			if (apt.enpUserId === signerUserId) continue
			try {
				const dmBody =
					usesDoconchainPrincipalSignature &&
					(first.signerRole === "principal" || first.signerRole === "witness")
						? [
								`${enpName} needs you to confirm the electronic notarial book entry for "${documentTitle}".`,
								"",
								"Open this link, read the acknowledgment, check the box, then confirm. We will record the signature you already used on the document:",
								signEnbUrl,
							].join("\n")
						: [
								`${enpName} needs you to sign the electronic notarial book entry for "${documentTitle}".`,
								"",
								signEnbUrl,
							].join("\n")
				await this.messages.sendDirectTextMessage({
					senderUserId: apt.enpUserId,
					recipientUserId: signerUserId,
					content: dmBody,
				})
				this.log.log(
					`ENB signing invite DM sent to user ${signerUserId} (${first.signerRole}) appointment=${apt.id}`
				)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`ENB signing invite DM failed user=${signerUserId} appointment=${apt.id}: ${msg.slice(0, 200)}`
				)
			}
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
