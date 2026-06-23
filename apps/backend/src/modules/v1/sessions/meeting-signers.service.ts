import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray } from "drizzle-orm"
import type { Response } from "express"

import type {
  DocoChainPlotLinkResult,
  DocoChainSignLinkResult,
  InitiateMeetingSigningResult,
  ListMeetingDocumentSignerAssignmentsResult,
  ListMeetingDocumentSignersResult,
  MarkMeetingDocumentPlottedResult,
  MarkSignedForCurrentUserResult,
  MeetingSignerParticipant,
} from "@repo/contracts"
import {
  appointmentDocuments,
  appointments,
  clientProfiles,
  enpProfiles,
  meetingSignatureRequests,
  quicksignProjects,
  quicksignSigners,
  sessionRoomGuests,
  sessionRooms,
  users,
} from "@repo/db/schema"

import {
  DoconchainAdapterService,
  isDoconchainProjectCompleted,
} from "@/services/doconchain/doconchain-adapter.service"
import { DoconchainProjectProvisionService } from "@/services/doconchain/doconchain-project-provision.service"
import { generateDoconchainSignLink } from "@/services/doconchain/generate-sign-link"
import { NotarizedPdfDeliveryService } from "@/services/email/notarized-pdf-delivery.service"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { doconchainOrgEmailFallback } from "@/config/env.config"
import { assertMeetingNotarizedPdfViewAllowed } from "@/modules/v1/appointments/lib/meeting-payment-gates"
import { assertEnpCommissionAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-government-id-allows-notarial-acts"
import { FilesService } from "@/modules/v1/files/files.service"
import { IenAttestationService } from "@/modules/v1/ien-attestation/ien-attestation.service"
import { RegistryService } from "@/modules/v1/registry/registry.service"
import { ensureReviewFileQuicksignLink } from "@/modules/v1/quicksign/lib/ensure-review-quicksign-link"
import { completePreSignedDocumentSigning } from "@/modules/v1/quicksign/lib/complete-pre-signed-document-signing"
import {
	ensurePreSignedMeetingQuicksignRow,
	isPreSignedMeetingDocument,
} from "@/modules/v1/quicksign/lib/pre-signed-meeting-document"

type MeetingSignerRole = "notary" | "principal" | "witness"

@Injectable()
export class MeetingSignersService {
  private readonly log = new Logger(MeetingSignersService.name)

  constructor(
    private readonly dc: DoconchainAdapterService,
    private readonly doconchainProvision: DoconchainProjectProvisionService,
    private readonly notarizedPdfDelivery: NotarizedPdfDeliveryService,
    private readonly notarizedArchive: NotarizedPdfArchiveService,
    private readonly files: FilesService,
    private readonly ienAttestation: IenAttestationService,
    private readonly registry: RegistryService
  ) { }

  async listMeetingSignerParticipants(
    ctx: QlegalSessionContext | null,
    meetingId: string
  ): Promise<MeetingSignerParticipant[]> {
    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    this.assertAuthenticated(ctx)
    await this.assertCanParticipateInMeeting(ctx, apt)

    const [room] = await db
      .select({ id: sessionRooms.id })
      .from(sessionRooms)
      .where(eq(sessionRooms.appointmentId, apt.id))
      .limit(1)

    const guestIds = room?.id
      ? (
        await db
          .select({ userId: sessionRoomGuests.userId })
          .from(sessionRoomGuests)
          .where(eq(sessionRoomGuests.sessionRoomId, room.id))
      ).map(g => g.userId)
      : []

    const userIds = [...new Set([apt.enpUserId, apt.clientUserId, ...guestIds])]
    const emails = await this.loadEmails(userIds)
    const names = await this.loadDisplayNames(userIds)

    const out: MeetingSignerParticipant[] = []
    for (const userId of userIds) {
      const email = emails.get(userId)
      if (!email) continue
      let role: MeetingSignerParticipant["role"] = "guest_signer"
      if (userId === apt.enpUserId) role = "enp"
      else if (userId === apt.clientUserId) role = "client"
      out.push({
        userId,
        displayName: names.get(userId) ?? "Participant",
        email,
        role,
      })
    }
    return out
  }

  async listMeetingDocumentSignerAssignments(
    ctx: QlegalSessionContext | null,
    meetingId: string,
    documentId: string
  ): Promise<ListMeetingDocumentSignerAssignmentsResult> {
    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    this.assertAuthenticated(ctx)
    await this.assertCanParticipateInMeeting(ctx, apt)
    await this.assertDocumentOnAppointment(apt.id, documentId)

    const rows = await db
      .select({
        signerUserId: meetingSignatureRequests.signerUserId,
        signerRole: meetingSignatureRequests.signerRole,
        signingOrder: meetingSignatureRequests.signingOrder,
      })
      .from(meetingSignatureRequests)
      .where(
        and(
          eq(meetingSignatureRequests.appointmentId, apt.id),
          eq(meetingSignatureRequests.documentFileObjectId, documentId)
        )
      )
      .orderBy(asc(meetingSignatureRequests.signingOrder))

    return {
      signers: rows.map(r => ({
        userId: r.signerUserId,
        role: r.signerRole as MeetingSignerRole,
        signingOrder: r.signingOrder,
      })),
    }
  }

  async setMeetingDocumentSigners(
    ctx: QlegalSessionContext | null,
    meetingId: string,
    documentId: string,
    signers: { userId: string; role: MeetingSignerRole }[]
  ): Promise<ListMeetingDocumentSignerAssignmentsResult> {
    if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    if (ctx.userId !== apt.enpUserId) {
      throw new ORPCError("FORBIDDEN", { message: "Only the ENP may assign signers" })
    }
    await this.assertEnpCommissionActiveForNotarialActs(apt.enpUserId)
    if (apt.status !== "in_session") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Signer assignment is only allowed during an active session",
      })
    }

    await this.assertDocumentOnAppointment(apt.id, documentId)
    let qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
    if (!qs?.id) {
      await ensurePreSignedMeetingQuicksignRow(apt.enpUserId, apt.id, documentId)
      qs = (await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)) ?? qs
    }
    const isPreSigned = qs?.id
      ? await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
      : await isPreSignedMeetingDocument(apt.id, documentId)
    if (!isPreSigned && !qs?.doconchainProjectUuid) {
      throw new ORPCError("BAD_REQUEST", {
        message: "DocOnChain project is required before assigning signers",
      })
    }
    if (!qs?.id) {
      throw new ORPCError("BAD_REQUEST", { message: "QuickSign project is required" })
    }
    const quicksignProject = qs

    const participants = await this.listMeetingSignerParticipants(ctx, meetingId)
    const participantIds = new Set(participants.map(p => p.userId))
    for (const s of signers) {
      if (!participantIds.has(s.userId)) {
        throw new ORPCError("BAD_REQUEST", { message: "All signers must be meeting participants" })
      }
    }

    const nonEnp = signers.filter(s => s.userId !== apt.enpUserId)
    if (nonEnp.length === 0) {
      throw new ORPCError("BAD_REQUEST", {
        message: "At least one signer besides the ENP (notary) is required",
      })
    }

    const userMeta = await this.loadSignerUserMeta(signers.map(s => s.userId))
    for (const s of signers) {
      if (!userMeta.has(s.userId)) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Each signer must have a profile with email before assignment",
        })
      }
    }

    if (!isPreSigned) {
      try {
        const projectUuid = await this.ensureDoconchainProjectForSignerAssignment({
          apt,
          documentId,
          qs: quicksignProject,
          subOrgIds: await this.resolveEnpSubOrgIds(apt.enpUserId),
          enpUserId: apt.enpUserId,
          signers,
          userMeta,
        })
        await this.syncDoconchainProjectSigners({
          enpUserId: apt.enpUserId,
          projectUuid,
          signers,
          userMeta,
        })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        this.log.warn(`DocOnChain signer sync failed document=${documentId}: ${msg.slice(0, 280)}`)
        throw new ORPCError("BAD_REQUEST", {
          message: `Could not register signers in DocOnChain: ${msg.slice(0, 240)}`,
        })
      }
    }

    const now = new Date()
    await db
      .delete(meetingSignatureRequests)
      .where(
        and(
          eq(meetingSignatureRequests.appointmentId, apt.id),
          eq(meetingSignatureRequests.documentFileObjectId, documentId)
        )
      )

    let order = 1
    for (const s of signers) {
      const role: MeetingSignerRole =
        s.userId === apt.enpUserId ? "notary" : s.role === "witness" ? "witness" : "principal"
      await db.insert(meetingSignatureRequests).values({
        appointmentId: apt.id,
        documentFileObjectId: documentId,
        signerUserId: s.userId,
        signerRole: role,
        signingOrder: order,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      })
      order += 1
    }

    await db.delete(quicksignSigners).where(eq(quicksignSigners.projectId, quicksignProject.id))

    order = 1
    for (const s of signers) {
      const meta = userMeta.get(s.userId)
      if (!meta) continue
      await db.insert(quicksignSigners).values({
        projectId: quicksignProject.id,
        firstName: meta.firstName,
        lastName: meta.lastName,
        email: meta.email,
        sequenceOrder: order,
        createdAt: now,
        updatedAt: now,
      })
      order += 1
    }

    this.log.debug(
      `setMeetingDocumentSigners appointment=${apt.id} document=${documentId} count=${signers.length}`
    )

    if (isPreSigned) {
      await completePreSignedDocumentSigning({
        projectId: quicksignProject.id,
        appointmentId: apt.id,
        documentFileId: documentId,
      })
      try {
        await this.registry.syncActsFromEndedMeeting({
          appointmentId: apt.id,
          enpUserId: apt.enpUserId,
          meetingEndedAt: new Date(),
          onlyFileObjectId: documentId,
          allowDuringActiveSession: true,
          allowWhenMeetingSignaturesComplete: true,
        })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        this.log.warn(`Registry act sync after pre-signed assign skipped: ${msg.slice(0, 200)}`)
      }
    }

    return this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
  }

  async listMeetingDocumentSigners(
    ctx: QlegalSessionContext | null,
    meetingId: string,
    documentId: string
  ): Promise<ListMeetingDocumentSignersResult> {
    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    this.assertAuthenticated(ctx)
    await this.assertCanParticipateInMeeting(ctx, apt)
    await this.assertDocumentOnAppointment(apt.id, documentId)

    let qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)

    const isPreSigned = qs?.id
      ? await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
      : await isPreSignedMeetingDocument(apt.id, documentId)
    const resolvedSigningMode = qs?.signingMode ?? (isPreSigned ? "pre_signed" : "live")
    const projectUuid = qs?.doconchainProjectUuid?.trim()
    if (projectUuid && !isPreSigned) {
      const enp = await this.loadEnpRow(apt.enpUserId)
      if (enp?.email) {
        await this.syncMeetingSignaturesFromDoconchain(apt.id, documentId, projectUuid, enp.email)
      }
    }

    const rows = await db
      .select({
        signerUserId: meetingSignatureRequests.signerUserId,
        signerRole: meetingSignatureRequests.signerRole,
        signingOrder: meetingSignatureRequests.signingOrder,
        status: meetingSignatureRequests.status,
        signedAt: meetingSignatureRequests.signedAt,
      })
      .from(meetingSignatureRequests)
      .where(
        and(
          eq(meetingSignatureRequests.appointmentId, apt.id),
          eq(meetingSignatureRequests.documentFileObjectId, documentId)
        )
      )
      .orderBy(asc(meetingSignatureRequests.signingOrder))

    const userIds = rows.map(r => r.signerUserId)
    const emails = await this.loadEmails(userIds)
    const names = await this.loadDisplayNames(userIds)

    const qsSignerCount = qs
      ? (
        await db
          .select({ id: quicksignSigners.id })
          .from(quicksignSigners)
          .where(eq(quicksignSigners.projectId, qs.id))
      ).length
      : 0

    let currentAssigned = false
    const signers = rows.map(r => {
      const signed = r.status === "signed"
      let status: "signed" | "current" | "waiting" = "waiting"
      if (signed) status = "signed"
      else if (!currentAssigned) {
        const priorUnsigned = rows.some(
          p => p.signingOrder < r.signingOrder && p.status !== "signed"
        )
        if (!priorUnsigned) {
          status = "current"
          currentAssigned = true
        }
      }
      return {
        userId: r.signerUserId,
        email: emails.get(r.signerUserId) ?? "",
        displayName: names.get(r.signerUserId) ?? "Signer",
        sequence: r.signingOrder,
        role: r.signerRole as MeetingSignerRole,
        signedAt: r.signedAt ? r.signedAt.toISOString() : null,
        status,
      }
    })

    const signedCount = signers.filter(s => s.status === "signed").length
    const totalCount = signers.length
    const completed = totalCount > 0 && signedCount === totalCount

    // Do not resolve vault PDF URLs here — that blocks the meeting UI. View/Download use
    // GET …/notarized-pdf on demand; background job copies the sealed file into our storage.
    const notarizedDocumentUrl: string | null = null

    if (completed && qs?.id) {
      const quicksignProjectId = qs.id
      if (projectUuid && qs.status !== "completed") {
        const now = new Date()
        await db
          .update(quicksignProjects)
          .set({ status: "completed", completedAt: now, updatedAt: now })
          .where(eq(quicksignProjects.id, qs.id))
        const [refreshedQs] = await db
          .select(this.quicksignProjectSelectFields)
          .from(quicksignProjects)
          .where(eq(quicksignProjects.id, qs.id))
          .limit(1)
        if (refreshedQs) qs = refreshedQs
      }

      this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(quicksignProjectId)
      this.notarizedArchive.scheduleArchiveToS3(quicksignProjectId)
    }

    const notarizationStatus = qs?.status ?? null
    const notarizedStoredInDb = Boolean(qs?.notarizedFileObjectId?.trim())
    if (qs?.id) {
      await ensureReviewFileQuicksignLink(qs.id)
    }
    const isPreSignedForPdf = qs?.id
      ? await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
      : false
    let notarizedPdfReady = false
    if ((completed || isPreSignedForPdf) && qs?.id) {
      try {
        notarizedPdfReady = await this.notarizedArchive.probeQuicksignNotarizedPdfReady(qs.id)
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        this.log.debug(
          `Meeting notarized PDF readiness probe skipped project=${qs.id}: ${msg.slice(0, 120)}`
        )
      }
    }

    return {
      signers,
      persistedSignerCount: qsSignerCount,
      signedCount,
      totalCount,
      completed,
      plotCompletedAt: qs?.plotCompletedAt?.toISOString() ?? null,
      doconchainProjectUuid: qs?.doconchainProjectUuid?.trim() ?? null,
      signingMode: resolvedSigningMode,
      notarizedDocumentUrl,
      notarizationStatus,
      notarizedStoredInDb,
      notarizedPdfReady,
    }
  }

  /**
   * Resolves a sealed PDF HTTPS URL from DocOnChain using only the persisted create-project id
   * (`quicksign_projects.doconchainProjectUuid`). Vault list row `uuid` is resolved at runtime — never stored.
   */
  private async resolveNotarizedDocumentUrlForMeeting(
    enpUserId: string,
    projectUuid: string,
    quicksignProjectId: string,
    currentStatus: typeof quicksignProjects.$inferSelect.status,
    opts?: { deepVaultScan?: boolean }
  ): Promise<string | null> {
    const enp = await this.loadEnpRow(enpUserId)
    if (!enp?.email) return null

    try {
      this.dc.clearTokenCacheForEmail(enp.email)
      const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })

      let url = await this.dc.fetchSignedPdfUrlFromProjectFast({ token, projectUuid })
      if (!url?.startsWith("http")) {
        const vault = await this.dc.resolveVaultNotarizedPdf({
          token,
          projectUuid,
          maxVaultListPages: opts?.deepVaultScan ? undefined : 3,
        })
        if (vault.outcome === "ok" && vault.signedPdfUrl?.startsWith("http")) {
          url = vault.signedPdfUrl
        }
      }

      if (!url?.startsWith("http")) return null

      if (currentStatus !== "completed") {
        const now = new Date()
        await db
          .update(quicksignProjects)
          .set({ status: "completed", completedAt: now, updatedAt: now })
          .where(eq(quicksignProjects.id, quicksignProjectId))
      }

      return url
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      this.log.debug(
        `resolveNotarizedDocumentUrlForMeeting project=${projectUuid.slice(0, 8)}…: ${msg.slice(0, 160)}`
      )
      return null
    }
  }

  private async syncMeetingSignaturesFromDoconchain(
    appointmentId: string,
    documentFileId: string,
    projectUuid: string,
    enpEmail: string
  ): Promise<boolean> {
    try {
      this.dc.clearTokenCacheForEmail(enpEmail)
      const token = await this.dc.getAccessToken(enpEmail, { allowOrgFallback: false })
      const details = await this.dc.getProjectDetails({ token, projectUuid })
      if (!details?.signers.length) return false

      const reqRows = await db
        .select({
          id: meetingSignatureRequests.id,
          signerUserId: meetingSignatureRequests.signerUserId,
          status: meetingSignatureRequests.status,
        })
        .from(meetingSignatureRequests)
        .where(
          and(
            eq(meetingSignatureRequests.appointmentId, appointmentId),
            eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
          )
        )

      const now = new Date()
      for (const row of reqRows) {
        const [user] = await db
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, row.signerUserId))
          .limit(1)
        const emailNorm = user?.email?.trim().toLowerCase()
        if (!emailNorm) continue

        const dcSigner = details.signers.find(s => s.email.trim().toLowerCase() === emailNorm)
        if (!dcSigner?.signedAt || row.status === "signed") continue

        await db
          .update(meetingSignatureRequests)
          .set({ status: "signed", signedAt: dcSigner.signedAt, updatedAt: now })
          .where(eq(meetingSignatureRequests.id, row.id))
      }

      return isDoconchainProjectCompleted(details)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      this.log.debug(`Meeting DC signer sync skipped: ${msg.slice(0, 160)}`)
      return false
    }
  }

  async streamMeetingDocumentNotarizedPdf(
    ctx: QlegalSessionContext | null,
    meetingId: string,
    documentId: string,
    res: Response,
    opts?: { download?: boolean }
  ): Promise<void> {
    if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    await this.assertCanParticipateInMeeting(ctx, apt)
    await this.assertDocumentOnAppointment(apt.id, documentId)
    await assertMeetingNotarizedPdfViewAllowed(apt.id, ctx.userId, apt.enpUserId, {
      documentFileObjectId: documentId,
      appointmentStatus: apt.status,
      clientUserId: apt.clientUserId,
    })

    const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
    if (!qs?.id) {
      throw new ORPCError("BAD_REQUEST", { message: "QuickSign project is required" })
    }

    await ensureReviewFileQuicksignLink(qs.id)

    const isPreSigned = await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
    if (!isPreSigned && !qs.doconchainProjectUuid?.trim()) {
      throw new ORPCError("BAD_REQUEST", { message: "DocOnChain project is required" })
    }

    await this.backfillMeetingSignatureRequestsIfMissing(
      apt.id,
      documentId,
      apt.enpUserId,
      apt.clientUserId
    )

    const rowsBeforeSync = await db
      .select({ status: meetingSignatureRequests.status })
      .from(meetingSignatureRequests)
      .where(
        and(
          eq(meetingSignatureRequests.appointmentId, apt.id),
          eq(meetingSignatureRequests.documentFileObjectId, documentId)
        )
      )

    if (!rowsBeforeSync.length) {
      throw new ORPCError("BAD_REQUEST", { message: "No signers assigned for this document" })
    }

    if (isPreSigned) {
      const allSignedLocally = rowsBeforeSync.every(r => r.status === "signed")
      if (!allSignedLocally) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Notarized PDF is available after the session is created for this document",
        })
      }

      const now = new Date()
      if (qs.status !== "completed") {
        await db
          .update(quicksignProjects)
          .set({ status: "completed", completedAt: now, updatedAt: now })
          .where(eq(quicksignProjects.id, qs.id))
      }

      try {
        await this.registry.syncActsFromEndedMeeting({
          appointmentId: apt.id,
          enpUserId: apt.enpUserId,
          meetingEndedAt: now,
          onlyFileObjectId: documentId,
          allowDuringActiveSession: true,
          allowWhenMeetingSignaturesComplete: true,
        })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        this.log.warn(`Registry act sync before pre-signed PDF view skipped: ${msg.slice(0, 200)}`)
      }

      await this.notarizedArchive.streamQuicksignNotarizedPdf(qs.id, res, {
        download: opts?.download === true,
      })
      return
    }

    const enp = await this.loadEnpRow(apt.enpUserId)
    if (!enp?.email) {
      throw new ORPCError("BAD_REQUEST", {
        message: "ENP profile email is required for DocOnChain vault access",
      })
    }

    const projectUuid = qs.doconchainProjectUuid!.trim()

    const dcCompleted = await this.syncMeetingSignaturesFromDoconchain(
      apt.id,
      documentId,
      projectUuid,
      enp.email
    )

    const rows = await db
      .select({ status: meetingSignatureRequests.status })
      .from(meetingSignatureRequests)
      .where(
        and(
          eq(meetingSignatureRequests.appointmentId, apt.id),
          eq(meetingSignatureRequests.documentFileObjectId, documentId)
        )
      )

    const allSignedLocally = rows.every(r => r.status === "signed")
    if (!allSignedLocally && !dcCompleted) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Notarized PDF is available after all assigned signers have signed",
      })
    }

    const now = new Date()
    if ((dcCompleted || allSignedLocally) && qs.status !== "completed") {
      await db
        .update(quicksignProjects)
        .set({ status: "completed", completedAt: now, updatedAt: now })
        .where(eq(quicksignProjects.id, qs.id))
    }

    if (dcCompleted || allSignedLocally) {
      if (!qs.notarizedPdfEmailedAt) {
        this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(qs.id)
      }
      this.notarizedArchive.scheduleArchiveToS3(qs.id)
    }

    if (dcCompleted || allSignedLocally) {
      try {
        await this.registry.syncActsFromEndedMeeting({
          appointmentId: apt.id,
          enpUserId: apt.enpUserId,
          meetingEndedAt: now,
          onlyFileObjectId: documentId,
          allowDuringActiveSession: true,
          allowWhenMeetingSignaturesComplete: allSignedLocally,
        })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        this.log.warn(`Registry act sync before notarized PDF view skipped: ${msg.slice(0, 200)}`)
      }
    }

    const projectUuidForSync = qs.doconchainProjectUuid!.trim()
    await this.notarizedArchive.streamQuicksignNotarizedPdf(qs.id, res, {
      download: opts?.download === true,
      beforeResolveAttempt:
        enp?.email && projectUuidForSync
          ? async () => {
              await this.syncMeetingSignaturesFromDoconchain(
                apt.id,
                documentId,
                projectUuidForSync,
                enp.email!
              )
            }
          : undefined,
    })
  }

  async generateMeetingDocumentPlotLink(
    ctx: QlegalSessionContext | null,
    meetingId: string,
    documentId: string
  ): Promise<DocoChainPlotLinkResult> {
    if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    if (ctx.userId !== apt.enpUserId) {
      throw new ORPCError("FORBIDDEN", { message: "Only the ENP may plot signature fields" })
    }
    await this.assertEnpCommissionActiveForNotarialActs(apt.enpUserId)
    if (apt.status !== "in_session") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Plotting is only allowed during an active session",
      })
    }

    await this.assertDocumentOnAppointment(apt.id, documentId)
    const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
    await this.assertMeetingDocumentAllowsLiveSigning(qs)
    if (!qs?.doconchainProjectUuid) {
      throw new ORPCError("BAD_REQUEST", {
        message: "DocOnChain project is required before plotting",
      })
    }

    const assignments = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
    if (!assignments.signers.length) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Assign signers before plotting signature fields",
      })
    }
    if (qs.plotCompletedAt) {
      throw new ORPCError("BAD_REQUEST", { message: "This document has already been plotted" })
    }

    const enp = await this.loadEnpRow(apt.enpUserId)
    if (!enp?.email) {
      throw new ORPCError("BAD_REQUEST", {
        message: "ENP profile email is required for DocOnChain plotting",
      })
    }

    this.dc.clearTokenCacheForEmail(enp.email)
    const orgFb = doconchainOrgEmailFallback()
    if (orgFb) this.dc.clearTokenCacheForEmail(orgFb)

    try {
      const signers = [...assignments.signers]
        .sort((a, b) => a.signingOrder - b.signingOrder)
        .map(s => ({ userId: s.userId, role: s.role }))
      const userMeta = await this.loadSignerUserMeta(signers.map(s => s.userId))

      const projectUuid = await this.ensureDoconchainProjectForSignerAssignment({
        apt,
        documentId,
        qs,
        subOrgIds: await this.resolveEnpSubOrgIds(apt.enpUserId),
        enpUserId: apt.enpUserId,
        signers,
        userMeta,
      })
      await this.syncDoconchainProjectSigners({
        enpUserId: apt.enpUserId,
        projectUuid,
        signers,
        userMeta,
      })

      const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })
      const plotLink = await this.dc.getPlotLinkForBrowser({
        token,
        projectUuid,
      })
      return { plotLink }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      throw new ORPCError("BAD_REQUEST", {
        message: `Could not open DocOnChain plotter: ${msg.slice(0, 240)}`,
      })
    }
  }

  async markMeetingDocumentPlotted(
    ctx: QlegalSessionContext | null,
    meetingId: string,
    documentId: string
  ): Promise<MarkMeetingDocumentPlottedResult> {
    if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    if (ctx.userId !== apt.enpUserId) {
      throw new ORPCError("FORBIDDEN", { message: "Only the ENP may confirm plotting" })
    }
    await this.assertEnpCommissionActiveForNotarialActs(apt.enpUserId)
    if (apt.status !== "in_session") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Plotting confirmation is only allowed during an active session",
      })
    }

    await this.assertDocumentOnAppointment(apt.id, documentId)
    const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
    await this.assertMeetingDocumentAllowsLiveSigning(qs)
    if (!qs?.doconchainProjectUuid) {
      throw new ORPCError("BAD_REQUEST", { message: "DocOnChain project is required" })
    }

    const assignments = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
    if (!assignments.signers.length) {
      throw new ORPCError("BAD_REQUEST", { message: "Assign signers before confirming plotting" })
    }

    const now = new Date()
    await db
      .update(quicksignProjects)
      .set({
        plotCompletedAt: now,
        status: "pending_signatures",
        updatedAt: now,
      })
      .where(eq(quicksignProjects.id, qs.id))

    this.log.debug(`markMeetingDocumentPlotted appointment=${apt.id} document=${documentId}`)
    return { ok: true }
  }

  async initiateMeetingSigning(
    ctx: QlegalSessionContext | null,
    meetingId: string,
    documentId: string,
    email: string,
    projectUuidInput?: string,
    isPlotting?: boolean
  ): Promise<InitiateMeetingSigningResult> {
    if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    await this.assertCanParticipateInMeeting(ctx, apt)
    if (apt.status !== "in_session") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Signing is only allowed during an active session",
      })
    }

    await this.assertDocumentOnAppointment(apt.id, documentId)
    const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
    if (isPlotting !== true) {
      await this.assertMeetingDocumentAllowsLiveSigning(qs)
    }
    const projectUuid = this.requireMeetingDoconchainProjectUuid(qs)
    this.logClientProjectUuidMismatch(projectUuidInput, projectUuid)

    if (isPlotting === true) {
      if (ctx.userId !== apt.enpUserId) {
        throw new ORPCError("FORBIDDEN", { message: "Only the ENP may plot signature fields" })
      }
      const plot = await this.generateMeetingDocumentPlotLink(ctx, meetingId, documentId)
      return { projectUuid, link: plot.plotLink, kind: "plot" }
    }

    const signerEmail = email.trim()
    const sessionEmail = (await this.loadEmails([ctx.userId])).get(ctx.userId)
    if (!sessionEmail || sessionEmail.toLowerCase() !== signerEmail.toLowerCase()) {
      throw new ORPCError("FORBIDDEN", { message: "Signing email must match your account" })
    }

    const assignments = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
    const isAssignedSigner = assignments.signers.some(s => s.userId === ctx.userId)
    if (!isAssignedSigner) {
      throw new ORPCError("FORBIDDEN", { message: "You are not assigned to sign this document" })
    }

    await this.assertMeetingSignerCanSignNow({
      appointmentId: apt.id,
      documentId,
      signerUserId: ctx.userId,
      enpUserId: apt.enpUserId,
      plotCompletedAt: qs?.plotCompletedAt,
    })

    const enp = await this.loadEnpRow(apt.enpUserId)
    if (!enp?.email) {
      throw new ORPCError("BAD_REQUEST", {
        message: "ENP profile email is required for DocOnChain signing",
      })
    }

    try {
      const link = await this.mintFreshMeetingSignLink({
        projectUuid,
        signerEmail,
        enpEmail: enp.email,
      })
      return { projectUuid, link, kind: "sign" }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      throw new ORPCError("BAD_REQUEST", {
        message: `Could not open DocOnChain signing: ${msg.slice(0, 240)}`,
      })
    }
  }

  async generateMeetingDocumentSignLink(
    ctx: QlegalSessionContext | null,
    meetingId: string,
    documentId: string,
    signerEmail: string
  ): Promise<DocoChainSignLinkResult> {
    if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    await this.assertCanParticipateInMeeting(ctx, apt)
    if (apt.status !== "in_session") {
      throw new ORPCError("BAD_REQUEST", {
        message: "Signing is only allowed during an active session",
      })
    }
    await this.assertDocumentOnAppointment(apt.id, documentId)

    const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
    const projectUuid = this.requireMeetingDoconchainProjectUuid(qs)

    const email = signerEmail.trim()
    const sessionEmail = (await this.loadEmails([ctx.userId])).get(ctx.userId)
    if (!sessionEmail || sessionEmail.toLowerCase() !== email.toLowerCase()) {
      throw new ORPCError("FORBIDDEN", { message: "Signing email must match your account" })
    }

    const assignments = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
    if (!assignments.signers.some(s => s.userId === ctx.userId)) {
      throw new ORPCError("FORBIDDEN", { message: "You are not assigned to sign this document" })
    }

    await this.assertMeetingSignerCanSignNow({
      appointmentId: apt.id,
      documentId,
      signerUserId: ctx.userId,
      enpUserId: apt.enpUserId,
      plotCompletedAt: qs?.plotCompletedAt,
    })

    const enp = await this.loadEnpRow(apt.enpUserId)
    if (!enp?.email) {
      throw new ORPCError("BAD_REQUEST", {
        message: "ENP profile email is required for DocOnChain signing",
      })
    }

    try {
      const signLink = await this.mintFreshMeetingSignLink({
        projectUuid,
        signerEmail: email,
        enpEmail: enp.email,
      })
      return { signLink }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      throw new ORPCError("BAD_REQUEST", {
        message: `Could not generate signing link: ${msg.slice(0, 240)}`,
      })
    }
  }

  async markSignedForCurrentUser(
    ctx: QlegalSessionContext | null,
    meetingId: string,
    documentId: string
  ): Promise<MarkSignedForCurrentUserResult> {
    if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

    const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
    await this.assertCanParticipateInMeeting(ctx, apt)
    await this.assertDocumentOnAppointment(apt.id, documentId)

    const [row] = await db
      .select({
        id: meetingSignatureRequests.id,
        status: meetingSignatureRequests.status,
      })
      .from(meetingSignatureRequests)
      .where(
        and(
          eq(meetingSignatureRequests.appointmentId, apt.id),
          eq(meetingSignatureRequests.documentFileObjectId, documentId),
          eq(meetingSignatureRequests.signerUserId, ctx.userId)
        )
      )
      .limit(1)

    if (!row) {
      throw new ORPCError("NOT_FOUND", { message: "You are not assigned to sign this document" })
    }

    if (row.status === "signed") {
      return { ok: true }
    }

    const now = new Date()
    await db
      .update(meetingSignatureRequests)
      .set({ status: "signed", signedAt: now, updatedAt: now })
      .where(eq(meetingSignatureRequests.id, row.id))

    return { ok: true }
  }

  private assertAuthenticated(
    ctx: QlegalSessionContext | null
  ): asserts ctx is QlegalSessionContext {
    if (!ctx?.userId) {
      throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
    }
  }

  /** DocOnChain project id is server-owned — never trust a client-supplied UUID for signing/plotting. */
  private requireMeetingDoconchainProjectUuid(
    qs: { doconchainProjectUuid: string | null } | null | undefined
  ): string {
    const uuid = qs?.doconchainProjectUuid?.trim()
    if (!uuid) {
      throw new ORPCError("BAD_REQUEST", { message: "DocOnChain project is required" })
    }
    return uuid
  }

  private logClientProjectUuidMismatch(clientUuid: string | undefined, serverUuid: string): void {
    const client = clientUuid?.trim()
    if (client && client !== serverUuid) {
      this.log.warn(
        `Ignoring stale client DocOnChain UUID ${client.slice(0, 8)}… — server project is ${serverUuid.slice(0, 8)}…`
      )
    }
  }

  /** Applies to principal, witness, guest, and notary — signing order is enforced for everyone. */
  private async assertMeetingSignerCanSignNow(args: {
    appointmentId: string
    documentId: string
    signerUserId: string
    enpUserId: string
    plotCompletedAt: Date | null | undefined
  }): Promise<void> {
    if (!args.plotCompletedAt && args.signerUserId !== args.enpUserId) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Wait for the ENP to plot signature fields before signing",
      })
    }

    const rows = await db
      .select({
        signerUserId: meetingSignatureRequests.signerUserId,
        signingOrder: meetingSignatureRequests.signingOrder,
        status: meetingSignatureRequests.status,
      })
      .from(meetingSignatureRequests)
      .where(
        and(
          eq(meetingSignatureRequests.appointmentId, args.appointmentId),
          eq(meetingSignatureRequests.documentFileObjectId, args.documentId)
        )
      )
      .orderBy(asc(meetingSignatureRequests.signingOrder))

    const mine = rows.find(r => r.signerUserId === args.signerUserId)
    if (!mine) {
      throw new ORPCError("FORBIDDEN", { message: "You are not assigned to sign this document" })
    }
    if (mine.status === "signed") {
      throw new ORPCError("BAD_REQUEST", { message: "You have already signed this document" })
    }

    const earlierUnsigned = rows.some(
      r => r.signingOrder < mine.signingOrder && r.status !== "signed"
    )
    if (earlierUnsigned) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Wait for earlier signers to finish before opening your signing link",
      })
    }
  }

  private mintFreshMeetingSignLink(args: {
    projectUuid: string
    signerEmail: string
    enpEmail: string
  }): Promise<string> {
    return generateDoconchainSignLink(this.dc, {
      projectUuid: args.projectUuid,
      signerEmail: args.signerEmail,
      projectOwnerEmail: args.enpEmail,
    })
  }

  private async assertEnpCommissionActiveForNotarialActs(enpUserId: string): Promise<void> {
    const govId = await assertGovernmentIdAllowsNotarialActs(enpUserId)
    if (!govId.ok) {
      throw new ORPCError("FORBIDDEN", { message: govId.detail })
    }
    const commission = await assertEnpCommissionAllowsNotarialActs(enpUserId)
    if (!commission.ok) {
      throw new ORPCError("FORBIDDEN", { message: commission.detail })
    }
  }

  private async loadAppointmentForMeeting(ctx: QlegalSessionContext | null, meetingId: string) {
    this.assertAuthenticated(ctx)
    const [row] = await db
      .select()
      .from(appointments)
      .where(eq(appointments.id, meetingId))
      .limit(1)
    if (!row) throw new ORPCError("NOT_FOUND", { message: `Meeting ${meetingId} not found` })
    return row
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

  /**
   * IEN review queues create one QuickSign appointment per document. If finalize was retried
   * after `appointment_id` was set but before signers were assigned, repair rows so PDF view works.
   */
  async ensureMeetingSignatureRequestsForQuicksignDocument(
    appointmentId: string,
    documentId: string,
    enpUserId: string,
    clientUserId: string | null
  ): Promise<void> {
    await this.backfillMeetingSignatureRequestsIfMissing(
      appointmentId,
      documentId,
      enpUserId,
      clientUserId
    )
  }

  /**
   * IEN review queues create one QuickSign appointment per document. If finalize was retried
   * after `appointment_id` was set but before signers were assigned, repair rows so PDF view works.
   */
  private async backfillMeetingSignatureRequestsIfMissing(
    appointmentId: string,
    documentId: string,
    enpUserId: string,
    clientUserId: string | null
  ): Promise<void> {
    const [existing] = await db
      .select({ id: meetingSignatureRequests.id })
      .from(meetingSignatureRequests)
      .where(
        and(
          eq(meetingSignatureRequests.appointmentId, appointmentId),
          eq(meetingSignatureRequests.documentFileObjectId, documentId)
        )
      )
      .limit(1)
    if (existing) return

    if (!clientUserId) return

    const now = new Date()
    await db.insert(meetingSignatureRequests).values([
      {
        appointmentId,
        documentFileObjectId: documentId,
        signerUserId: clientUserId,
        signerRole: "principal",
        signingOrder: 1,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      },
      {
        appointmentId,
        documentFileObjectId: documentId,
        signerUserId: enpUserId,
        signerRole: "notary",
        signingOrder: 2,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      },
    ])
  }

  private async assertDocumentOnAppointment(appointmentId: string, documentId: string) {
    const [link] = await db
      .select({ fileObjectId: appointmentDocuments.fileObjectId })
      .from(appointmentDocuments)
      .where(
        and(
          eq(appointmentDocuments.appointmentId, appointmentId),
          eq(appointmentDocuments.fileObjectId, documentId)
        )
      )
      .limit(1)
    if (!link) throw new ORPCError("NOT_FOUND", { message: "Document not found on this meeting" })
  }

  private quicksignProjectSelectFields = {
    id: quicksignProjects.id,
    documentFileObjectId: quicksignProjects.documentFileObjectId,
    doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
    plotCompletedAt: quicksignProjects.plotCompletedAt,
    status: quicksignProjects.status,
    signingMode: quicksignProjects.signingMode,
    notarizedPdfEmailedAt: quicksignProjects.notarizedPdfEmailedAt,
    notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
  } as const

  private async assertMeetingDocumentAllowsLiveSigning(
    qs: { id: string } | null | undefined
  ): Promise<void> {
    if (!qs?.id) return
    if (await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Pre-signed documents skip live plotting and signing in DocOnChain",
      })
    }
  }

  /**
   * Prefer the QuickSign row linked to this appointment (IEN review queues create one
   * appointment per document). Fall back to ENP + file id for legacy meeting flows.
   */
  private async loadQuicksignProjectForDocument(
    enpUserId: string,
    documentId: string,
    appointmentId?: string
  ) {
    if (appointmentId) {
      const [byAppointmentDoc] = await db
        .select(this.quicksignProjectSelectFields)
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
        .select(this.quicksignProjectSelectFields)
        .from(quicksignProjects)
        .where(eq(quicksignProjects.appointmentId, appointmentId))
        .orderBy(desc(quicksignProjects.createdAt))
        .limit(1)
      if (byAppointment?.documentFileObjectId === documentId) return byAppointment
    }

    const [row] = await db
      .select(this.quicksignProjectSelectFields)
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

  private async loadEmails(userIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>()
    if (!userIds.length) return map
    const rows = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(inArray(users.id, userIds))
    for (const r of rows) {
      if (r.email) map.set(r.id, r.email)
    }
    return map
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

  /**
   * Registers signers on the DocOnChain draft project (insertion order: non-notary parties
   * first, notary last). DocOnChain `sequence` is the signing *group* (1 = same group), not
   * turn order — use 1 for every signer so principals/witnesses are not pushed to "next group".
   * QLegal enforces signing order via `meeting_signature_requests.signing_order`.
   * ENP is already the project creator when `creatorAsViewer` is false; addSigner may 409 for ME.
   */
  private async syncDoconchainProjectSigners(args: {
    enpUserId: string
    projectUuid: string
    signers: { userId: string; role: MeetingSignerRole }[]
    userMeta: Map<string, { firstName: string; lastName: string; email: string }>
  }) {
    const enp = await this.loadEnpRow(args.enpUserId)
    if (!enp?.email) {
      throw new Error("ENP profile email is required for DocOnChain signer registration")
    }

    const nonEnp = args.signers.filter(s => s.userId !== args.enpUserId)
    const enpSigner = args.signers.find(s => s.userId === args.enpUserId)
    const dcOrder = enpSigner ? [...nonEnp, enpSigner] : nonEnp

    const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })

    for (let i = 0; i < dcOrder.length; i++) {
      const signer = dcOrder[i]!
      const meta = args.userMeta.get(signer.userId)
      if (!meta) {
        throw new Error(`Missing signer metadata for user ${signer.userId}`)
      }

      const isEnpSigner = signer.userId === args.enpUserId
      const signingGroup = 1
      await this.dc.addSigner({
        token,
        projectUuid: args.projectUuid,
        email: meta.email,
        firstName: meta.firstName,
        lastName: meta.lastName,
        sequence: signingGroup,
        signerType: isEnpSigner ? "ME" : "GUEST",
      })

      this.log.debug(
        `DC addSigner project=${args.projectUuid.slice(0, 8)}… group=${signingGroup} order=${i + 1} email=${meta.email} type=${isEnpSigner ? "ME" : "GUEST"}`
      )
    }
  }

  /** Before first plot, mint a fresh DC project so signer order matches the ENP UI (creator is a signer, not viewer). */
  private async ensureDoconchainProjectForSignerAssignment(args: {
    apt: typeof appointments.$inferSelect
    documentId: string
    qs: {
      id: string
      doconchainProjectUuid: string | null
      plotCompletedAt: Date | null
    }
    subOrgIds: string[]
    enpUserId: string
    signers: { userId: string; role: MeetingSignerRole }[]
    userMeta: Map<string, { firstName: string; lastName: string; email: string }>
  }): Promise<string> {
    const existingUuid = args.qs.doconchainProjectUuid?.trim()
    if (!existingUuid) {
      throw new Error("DocOnChain project UUID is missing")
    }
    if (args.qs.plotCompletedAt) {
      return existingUuid
    }

    const [docLink] = await db
      .select({ displayName: appointmentDocuments.displayName })
      .from(appointmentDocuments)
      .where(
        and(
          eq(appointmentDocuments.appointmentId, args.apt.id),
          eq(appointmentDocuments.fileObjectId, args.documentId)
        )
      )
      .limit(1)

    const documentName = docLink?.displayName?.trim() || "document.pdf"
    const uuid = await this.doconchainProvision.createProjectUuidFromPdfFile({
      enpUserId: args.apt.enpUserId,
      subOrgIds: args.subOrgIds,
      fileObjectId: args.documentId,
      documentName,
      sessionMode: args.apt.sessionMode,
      logContext: "meeting.upload",
      creatorAsViewer: false,
    })

    const now = new Date()
    await db
      .update(quicksignProjects)
      .set({ doconchainProjectUuid: uuid, plotCompletedAt: null, updatedAt: now })
      .where(eq(quicksignProjects.id, args.qs.id))

    this.log.debug(
      `Recreated DC project for signer assignment appointment=${args.apt.id} document=${args.documentId} uuid=…${uuid.slice(-12)}`
    )
    return uuid
  }

  private async resolveEnpSubOrgIds(enpUserId: string): Promise<string[]> {
    const [enp] = await db
      .select({ subOrgId: enpProfiles.subOrgId })
      .from(enpProfiles)
      .where(eq(enpProfiles.userId, enpUserId))
      .limit(1)
    return enp?.subOrgId ? [enp.subOrgId] : []
  }

  private async loadEnpRow(enpUserId: string) {
    const [row] = await db
      .select({
        firstName: enpProfiles.firstName,
        lastName: enpProfiles.lastName,
        email: users.email,
      })
      .from(enpProfiles)
      .innerJoin(users, eq(users.id, enpProfiles.userId))
      .where(eq(enpProfiles.userId, enpUserId))
      .limit(1)
    return row
  }

  private async loadSignerUserMeta(
    userIds: string[]
  ): Promise<Map<string, { firstName: string; lastName: string; email: string }>> {
    const map = new Map<string, { firstName: string; lastName: string; email: string }>()
    if (!userIds.length) return map

    const emails = await this.loadEmails(userIds)
    const [cRows, eRows] = await Promise.all([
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
    ])

    for (const c of cRows) {
      const email = emails.get(c.userId)
      if (email) map.set(c.userId, { firstName: c.firstName, lastName: c.lastName, email })
    }
    for (const e of eRows) {
      const email = emails.get(e.userId)
      if (email) map.set(e.userId, { firstName: e.firstName, lastName: e.lastName, email })
    }
    for (const id of userIds) {
      if (map.has(id)) continue
      const email = emails.get(id)
      if (!email) continue
      map.set(id, { firstName: "Guest", lastName: ".", email })
    }
    return map
  }
}
