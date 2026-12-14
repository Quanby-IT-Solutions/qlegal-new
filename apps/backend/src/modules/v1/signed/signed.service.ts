import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, exists, inArray, isNotNull, isNull, notInArray, or, sql } from "drizzle-orm"

import type {
	CtcPaymentStatus,
	CtcRecordPrefill,
	CtcRecordRef,
	RegistryAct,
	RequestVoidDocument,
	SignedDocument,
	SignedDocumentCtcReview,
	SubmitCtcRequest,
	SubmitCtcRequestResult,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	documentReviewRequests,
	enbAccessRequests,
	enpProfiles,
	fileObjects,
	meetingSignatureRequests,
	paymentIntents,
	quicksignProjects,
	quicksignSigners,
	users,
} from "@repo/db/schema"
import { formatVerificationCode } from "@repo/notarial-pdf"

import { NotarizedPdfDeliveryService } from "@/services/email/notarized-pdf-delivery.service"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { DocumentReviewRequestsService } from "@/modules/v1/document-review-requests/document-review-requests.service"
import { ctcDenialReasonSummary } from "@/modules/v1/document-review-requests/lib/ctc-decision"
import { FilesService } from "@/modules/v1/files/files.service"
import { findQsignDocumentAccessForDocuments } from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import { RegistryService } from "@/modules/v1/registry/registry.service"
import { pdfBufferLooksEncrypted } from "@/utils/decrypt-doconchain-pdf"
import { dateToIsoOrEpoch } from "@/utils/safe-timestamp"

import { CtcPaymentService } from "./ctc-payment.service"
import {
	applyCtcRecordPrefill,
	buildCtcRecordPrefill,
	CTC_OPEN_STAGES,
	ctcOpenRequestConflictMessage,
	ctcSupportingFileIds,
	normalizeCtcSupportingFiles,
	pickCtcReviewForRecord,
	type CtcSourceRecord,
	type CtcSupportingFilesStored,
} from "./lib/ctc-request"
import { CTC_INELIGIBLE_MESSAGES, ctcEligibilityOf } from "./lib/ctc-eligibility"
import {
	resolveDocOnChainOpenPassword,
	shouldRevealSignedDocumentPassword,
} from "./lib/signed-document-access"

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "ENP"
}

function fileNameFromS3Key(key: string): string {
	const parts = key.split("/")
	return parts[parts.length - 1] ?? key
}

function assignedPrincipalOnDocumentExists(userId: string) {
	return exists(
		db
			.select({ id: sql`1` })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointments.id),
					eq(meetingSignatureRequests.documentFileObjectId, appointmentDocuments.fileObjectId),
					eq(meetingSignatureRequests.signerUserId, userId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
	)
}

function quicksignAssignedPrincipalOnDocumentExists(userId: string) {
	return exists(
		db
			.select({ id: sql`1` })
			.from(quicksignSigners)
			.innerJoin(quicksignProjects, eq(quicksignProjects.id, quicksignSigners.projectId))
			.innerJoin(users, eq(users.id, userId))
			.where(
				and(
					eq(quicksignSigners.role, "principal"),
					sql`lower(${quicksignSigners.email}) = lower(${users.email})`,
					eq(quicksignProjects.documentFileObjectId, appointmentDocuments.fileObjectId),
					or(
						eq(quicksignProjects.appointmentId, appointments.id),
						eq(quicksignProjects.enpUserId, appointments.enpUserId)
					)
				)
			)
	)
}

@Injectable()
export class SignedService {
	constructor(
		private readonly registry: RegistryService,
		private readonly ctcPayment: CtcPaymentService,
		private readonly notarizedPdfDelivery: NotarizedPdfDeliveryService,
		private readonly notarizedArchive: NotarizedPdfArchiveService,
		private readonly files: FilesService,
		private readonly documentReviews: DocumentReviewRequestsService
	) {}

	private async assertClientAccess(ctx: QlegalSessionContext): Promise<void> {
		// ENPs may also book as principals; every query below is scoped to clientUserId = ctx.userId.
		if (ctx.role === "client" || ctx.role === "enp") return
		if (ctx.role === "admin" || ctx.role === "super_admin" || ctx.role === "sub_org_admin") {
			throw new ORPCError("FORBIDDEN", {
				message: "Signed documents are available to clients only",
			})
		}

		const [clientRow] = await db
			.select({ userId: clientProfiles.userId })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, ctx.userId))
			.limit(1)
		if (!clientRow) {
			throw new ORPCError("FORBIDDEN", {
				message: "Signed documents are available to clients only",
			})
		}
	}

	async listDocuments(ctx: QlegalSessionContext | null): Promise<SignedDocument[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.assertClientAccess(ctx)
		await this.ctcPayment.syncPendingOnlinePaymentsForClient(ctx.userId)

		const sigAgg = db
			.select({
				appointmentId: meetingSignatureRequests.appointmentId,
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
				totalCount: sql<number>`count(*)::int`.as("total_count"),
				signedCount:
					sql<number>`count(*) filter (where ${meetingSignatureRequests.status} = 'signed')::int`.as(
						"signed_count"
					),
				lastSignedAt: sql<Date | null>`max(${meetingSignatureRequests.signedAt})`.as(
					"last_signed_at"
				),
			})
			.from(meetingSignatureRequests)
			.groupBy(
				meetingSignatureRequests.appointmentId,
				meetingSignatureRequests.documentFileObjectId
			)
			.as("sig_agg")

		const rows = await db
			.select({
				appointmentId: appointments.id,
				clientUserId: appointments.clientUserId,
				fileObjectId: appointmentDocuments.fileObjectId,
				displayName: appointmentDocuments.displayName,
				documentType: appointmentDocuments.documentType,
				enpUserId: appointments.enpUserId,
				kind: appointments.kind,
				appointmentStatus: appointments.status,
				notarizationType: sql<
					| "acknowledgment"
					| "jurat"
					| "oath_affirmation"
					| "copy_certification"
					| "signature_witnessing"
				>`coalesce(${appointmentDocuments.notarizationType}, ${appointments.notarizationType})`.as(
					"notarization_type"
				),
				docLinkedAt: appointmentDocuments.createdAt,
				totalCount: sigAgg.totalCount,
				signedCount: sigAgg.signedCount,
				lastSignedAt: sigAgg.lastSignedAt,
				s3Key: fileObjects.s3Key,
			})
			.from(appointments)
			.innerJoin(appointmentDocuments, eq(appointmentDocuments.appointmentId, appointments.id))
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.innerJoin(
				sigAgg,
				and(
					eq(sigAgg.appointmentId, appointments.id),
					eq(sigAgg.documentFileObjectId, appointmentDocuments.fileObjectId)
				)
			)
			.where(
				or(
					eq(appointments.clientUserId, ctx.userId),
					assignedPrincipalOnDocumentExists(ctx.userId),
					quicksignAssignedPrincipalOnDocumentExists(ctx.userId)
				)
			)
			.orderBy(desc(appointments.createdAt), desc(appointmentDocuments.createdAt))

		const candidateRows = rows.filter(r => (r.totalCount ?? 0) >= 1)
		if (candidateRows.length === 0) return []

		const qsKeys = new Map<
			string,
			{
				id: string
				status: string
				completedAt: Date | null
				notarizedPdfEmailedAt: Date | null
				/** DocOnChain vault UUID when this project was sealed on DocOnChain. */
				doconchainProjectUuid: string | null
				/** DocOnChain open password only; null for QSign seals. */
				documentPassword: string | null
			}
		>()
		const enpFilePairs = [
			...new Map(candidateRows.map(r => [`${r.enpUserId}:${r.fileObjectId}`, r] as const)).values(),
		]
		for (const chunk of chunkArray(enpFilePairs, 40)) {
			const enpIds = [...new Set(chunk.map(r => r.enpUserId))]
			const fileIds = [...new Set(chunk.map(r => r.fileObjectId))]
			const qsRows = await db
				.select({
					id: quicksignProjects.id,
					enpUserId: quicksignProjects.enpUserId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					status: quicksignProjects.status,
					completedAt: quicksignProjects.completedAt,
					notarizedPdfEmailedAt: quicksignProjects.notarizedPdfEmailedAt,
					doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
					documentPassword: quicksignProjects.documentPassword,
				})
				.from(quicksignProjects)
				.where(
					and(
						inArray(quicksignProjects.enpUserId, enpIds),
						inArray(quicksignProjects.documentFileObjectId, fileIds)
					)
				)
				.orderBy(desc(quicksignProjects.createdAt))

			for (const q of qsRows) {
				const key = `${q.enpUserId}:${q.documentFileObjectId}`
				const existing = qsKeys.get(key)
				// Prefer any completed project over a newer draft/re-plot for the same document.
				if (!existing || (existing.status !== "completed" && q.status === "completed")) {
					const doconchainProjectUuid = q.doconchainProjectUuid?.trim() || null
					qsKeys.set(key, {
						id: q.id,
						status: q.status,
						completedAt: q.completedAt,
						notarizedPdfEmailedAt: q.notarizedPdfEmailedAt,
						doconchainProjectUuid,
						documentPassword: resolveDocOnChainOpenPassword({
							doconchainProjectUuid,
							documentPassword: q.documentPassword,
						}),
					})
				}
			}
		}

		const completedRows = candidateRows.filter(r => {
			const qs = qsKeys.get(`${r.enpUserId}:${r.fileObjectId}`)
			const allSigned = (r.signedCount ?? 0) >= (r.totalCount ?? 0)
			const qsDone = qs?.status === "completed"
			// Show as soon as signing/notarization is complete — do not wait for session end.
			return allSigned || qsDone
		})

		if (completedRows.length === 0) return []

		// Heal stuck deliveries: re-arm email if notarization completed but Gmail never received it.
		for (const r of completedRows) {
			const qs = qsKeys.get(`${r.enpUserId}:${r.fileObjectId}`)
			if (qs?.status === "completed" && !qs.notarizedPdfEmailedAt) {
				this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(qs.id)
			}
		}

		const ctcRows = await db
			.select({
				id: enbAccessRequests.id,
				appointmentId: enbAccessRequests.appointmentId,
				documentFileObjectId: enbAccessRequests.documentFileObjectId,
				outcome: enbAccessRequests.outcome,
				refusalReason: enbAccessRequests.refusalReason,
				requestedAt: enbAccessRequests.requestedAt,
				decidedAt: enbAccessRequests.decidedAt,
				requesterPaymentMethod: enbAccessRequests.requesterPaymentMethod,
				quotedFeePhp: enbAccessRequests.quotedFeePhp,
				quoteSentAt: enbAccessRequests.quoteSentAt,
				paymentIntentId: enbAccessRequests.paymentIntentId,
				paymentStatus: paymentIntents.status,
			})
			.from(enbAccessRequests)
			.leftJoin(paymentIntents, eq(enbAccessRequests.paymentIntentId, paymentIntents.id))
			.where(
				and(
					eq(enbAccessRequests.requesterUserId, ctx.userId),
					eq(enbAccessRequests.certifiedTrueCopy, true)
				)
			)
			.orderBy(desc(enbAccessRequests.requestedAt))

		const ctcByDocKey = new Map<string, (typeof ctcRows)[number]>()
		for (const row of ctcRows) {
			if (!row.appointmentId || !row.documentFileObjectId) continue
			const key = `${row.appointmentId}:${row.documentFileObjectId}`
			if (!ctcByDocKey.has(key)) ctcByDocKey.set(key, row)
		}

		const unpaidOnlineCtcIds = [...ctcByDocKey.values()]
			.filter(row => Boolean(row.quoteSentAt) && row.paymentStatus !== "succeeded")
			.map(row => row.id)
		const succeededCtcRequestIds = new Set<string>()
		if (unpaidOnlineCtcIds.length > 0) {
			const succeededRows = await db
				.select({ enbAccessRequestId: paymentIntents.enbAccessRequestId })
				.from(paymentIntents)
				.where(
					and(
						inArray(paymentIntents.enbAccessRequestId, unpaidOnlineCtcIds),
						inArray(paymentIntents.provider, ["tlpe", "esnapped"]),
						eq(paymentIntents.status, "succeeded")
					)
				)
			for (const row of succeededRows) {
				if (row.enbAccessRequestId) succeededCtcRequestIds.add(row.enbAccessRequestId)
			}
		}

		const enpIds = [...new Set(completedRows.map(r => r.enpUserId))]
		const enpRows = await db
			.select({
				userId: enpProfiles.userId,
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
			})
			.from(enpProfiles)
			.where(inArray(enpProfiles.userId, enpIds))

		const enpNames = new Map(enpRows.map(e => [e.userId, formatEnpName(e)]))

		const entryHints = await this.registry.resolveEntryRequestedLabelsForAppointmentDocuments(
			completedRows.map(r => ({
				appointmentId: r.appointmentId,
				documentFileId: r.fileObjectId,
			}))
		)
		const registryMeta = await this.registry.resolveRegistryActMetaForAppointmentDocuments(
			completedRows.map(r => ({
				appointmentId: r.appointmentId,
				documentFileId: r.fileObjectId,
			}))
		)

		// RON-124 / RON-237: the Certified True Copy request shown per ENB record for this principal
		// (the open one if any, else the latest) and the latest released one.
		const ctcReviewByAct = new Map<string, SignedDocumentCtcReview>()
		const actIds = [
			...new Set(
				[...registryMeta.values()].map(m => m.registryActId).filter((id): id is string => !!id)
			),
		]
		if (actIds.length > 0) {
			const reviewRows = await db
				.select({
					id: documentReviewRequests.id,
					actId: documentReviewRequests.ctcRegistryActId,
					stage: documentReviewRequests.ctcStage,
					status: documentReviewRequests.status,
					referenceNo: documentReviewRequests.ctcReferenceNo,
					createdAt: documentReviewRequests.createdAt,
					ctcDenialReasons: documentReviewRequests.ctcDenialReasons,
					ctcDenialOtherReason: documentReviewRequests.ctcDenialOtherReason,
					hasLetter: sql<boolean>`${documentReviewRequests.ctcLetter} is not null`,
				})
				.from(documentReviewRequests)
				.where(
					and(
						eq(documentReviewRequests.clientUserId, ctx.userId),
						inArray(documentReviewRequests.ctcRegistryActId, actIds),
						isNotNull(documentReviewRequests.ctcStage)
					)
				)
				.orderBy(desc(documentReviewRequests.createdAt))
			const rowsByAct = new Map<string, (typeof reviewRows)[number][]>()
			for (const row of reviewRows) {
				if (!row.actId) continue
				const list = rowsByAct.get(row.actId) ?? []
				list.push(row)
				rowsByAct.set(row.actId, list)
			}
			for (const [actId, rows] of rowsByAct) {
				const { shown, latestRelease } = pickCtcReviewForRecord(rows)
				if (!shown) continue
				ctcReviewByAct.set(actId, {
					reviewRequestId: shown.id,
					referenceNo: shown.referenceNo,
					stage: shown.stage,
					requestedAt: shown.createdAt.toISOString(),
					...(shown.stage === "denied"
						? {
								denialReason: ctcDenialReasonSummary(shown),
								denialLetterAvailable: Boolean(shown.hasLetter),
							}
						: {}),
					latestRelease,
				})
			}
		}

		// QuickSign seals on our own verify page: their code keys the "Who can view" setting.
		const qsignAccessByDoc = await findQsignDocumentAccessForDocuments(enpIds, [
			...new Set(completedRows.map(r => r.fileObjectId)),
		])

		const seen = new Set<string>()
		const out: SignedDocument[] = []

		for (const r of completedRows) {
			const dedupeKey = `${r.appointmentId}:${r.fileObjectId}`
			if (seen.has(dedupeKey)) continue
			seen.add(dedupeKey)

			const title =
				r.displayName?.trim() || (r.s3Key ? fileNameFromS3Key(r.s3Key) : null) || "Document"
			const qs = qsKeys.get(`${r.enpUserId}:${r.fileObjectId}`)
			const completedAt = qs?.completedAt ?? r.lastSignedAt ?? r.docLinkedAt ?? new Date()
			const ctc = ctcByDocKey.get(dedupeKey)
			const meta = registryMeta.get(dedupeKey)
			const qsignAccess = qsignAccessByDoc.get(`${r.enpUserId}:${r.fileObjectId}`)
			// DocOnChain open passwords come from the project row (same as ENB). QSign
			// verification-page passwords are never revealed on the client notarized list.
			const viewerRelation = r.clientUserId === ctx.userId ? "owner" : "invited_signer"
			const ctcReview = meta?.registryActId
				? (ctcReviewByAct.get(meta.registryActId) ?? null)
				: null
			// RON-201: while the principal's CTC on this record is open, the original stays
			// locked to them, so its PDF password is not revealed either.
			const ctcLocksRecord =
				viewerRelation === "owner" &&
				ctcReview !== null &&
				(CTC_OPEN_STAGES as readonly string[]).includes(ctcReview.stage)
			const documentPassword =
				!ctcLocksRecord && shouldRevealSignedDocumentPassword(viewerRelation)
					? (qs?.documentPassword ?? null)
					: null

			out.push({
				id: dedupeKey,
				appointmentId: r.appointmentId,
				documentFileId: r.fileObjectId,
				documentTitle: title,
				documentType: r.documentType?.trim() || null,
				enpId: r.enpUserId,
				enpName: enpNames.get(r.enpUserId) ?? "ENP",
				appointmentKind: r.kind === "quicksign" ? "quicksign" : "standard",
				notarizationType: r.notarizationType,
				completedAt: dateToIsoOrEpoch(completedAt),
				registryEntryHint: entryHints.get(dedupeKey) ?? null,
				registryActId: meta?.registryActId ?? null,
				doconchainDocumentCode: meta?.doconchainDocumentCode ?? null,
				qsignVerificationCode: qsignAccess
					? formatVerificationCode(qsignAccess.verificationCode)
					: null,
				...(qsignAccess && qsignAccess.revisionNumber > 0
					? { qsignRevisionNumber: qsignAccess.revisionNumber }
					: {}),
				documentPassword,
				viewerRelation,
				ctcRequest: ctc
					? (() => {
							const paymentStatus = succeededCtcRequestIds.has(ctc.id)
								? "succeeded"
								: (ctc.paymentStatus ?? null)
							return {
								id: ctc.id,
								outcome: ctc.outcome,
								refusalReason: ctc.refusalReason ?? null,
								requestedAt: ctc.requestedAt.toISOString(),
								decidedAt: ctc.decidedAt?.toISOString() ?? null,
								requesterPaymentMethod: ctc.requesterPaymentMethod ?? null,
								quotedFeePhp: ctc.quotedFeePhp ?? null,
								quoteSentAt: ctc.quoteSentAt?.toISOString() ?? null,
								/** After a quote is sent, e-invoice payment is required before grant. */
								paymentRequired: Boolean(ctc.quoteSentAt),
								paymentPaid: paymentStatus === "succeeded",
								paymentStatus,
							}
						})()
					: null,
				ctcReview,
				voidRequest: meta?.voidRequest ?? null,
			})
		}

		out.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
		return out
	}

	/** RON-127: Copy Request letter fields prefilled from the chosen ENB record. */
	async getCtcRequestPrefill(
		ctx: QlegalSessionContext | null,
		input: CtcRecordRef
	): Promise<CtcRecordPrefill> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.assertClientAccess(ctx)
		const source = await this.registry.resolveCtcSourceRecord(ctx.userId, input)
		// RON-237: refuse while a request on this record is open, before the letter is filled in.
		await this.assertNoOpenCtcRequest(ctx.userId, source.act.id)
		// RON-152: refuse an uncopyable record now, before the letter, uploads and e-signature.
		await this.loadCopyableCtcSourceBytes(source)
		return this.buildCtcPrefill(ctx.userId, source)
	}

	/** RON-152: the sealed PDF bytes of a copyable record, or a clear BAD_REQUEST with the reason. */
	private async loadCopyableCtcSourceBytes(source: CtcSourceRecord): Promise<Buffer> {
		const bytes = source.quicksignProjectId
			? await this.notarizedArchive.awaitResolvedNotarizedPdfBytes(source.quicksignProjectId, {
					retryDelaysMs: [0],
				})
			: null
		const eligibility = ctcEligibilityOf({
			quicksignProjectId: source.quicksignProjectId,
			bytes,
			looksEncrypted: b => pdfBufferLooksEncrypted(Buffer.from(b)),
		})
		if (!eligibility.eligible || !bytes) {
			const reason = eligibility.eligible ? "pdf_unavailable" : eligibility.reason
			throw new ORPCError("BAD_REQUEST", {
				message: CTC_INELIGIBLE_MESSAGES[reason],
				data: { ctcEligibility: reason },
			})
		}
		return Buffer.from(bytes)
	}

	/**
	 * RON-127: a signed-in principal submits an e-signed Copy Request letter for an existing ENB
	 * record, with the required supporting files. The request goes only to the ENP on the registry
	 * act. The record-derived letter fields are always taken from the record, never the client.
	 */
	async submitCtcRequest(
		ctx: QlegalSessionContext | null,
		input: SubmitCtcRequest
	): Promise<SubmitCtcRequestResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.assertClientAccess(ctx)
		const clientUserId = ctx.userId

		const [client] = await db
			.select({ identityStatus: clientProfiles.identityStatus })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, clientUserId))
			.limit(1)
		if (client?.identityStatus !== "verified") {
			throw new ORPCError("FORBIDDEN", {
				message:
					"Complete identity verification on your Profile before requesting a certified true copy",
			})
		}

		const source = await this.registry.resolveCtcSourceRecord(clientUserId, input)
		await this.assertNoOpenCtcRequest(clientUserId, source.act.id)

		const supportingFiles = normalizeCtcSupportingFiles(input.supportingFiles)
		await this.assertCtcSupportingFilesOwned(clientUserId, supportingFiles)

		const prefill = await this.buildCtcPrefill(clientUserId, source)
		const letter = applyCtcRecordPrefill(input.letter, prefill)
		const copy = await this.storeCtcSourceCopy(clientUserId, source)

		const title = source.documentDisplayName || source.act.title
		return this.documentReviews.createCtcRequest({
			clientUserId,
			workspaceSubOrgId: ctx.activeSubOrgId ?? null,
			enpUserId: source.act.enpUserId,
			registryActId: source.act.id,
			title: `Certified True Copy – ${title}`,
			copyFileObjectId: copy.fileObjectId,
			copyDisplayName: title,
			letter,
			supportingFiles,
		})
	}

	/**
	 * RON-237: a principal may request a CTC of the same record any number of times, but only one
	 * may be open at a time. Released, denied and cancelled requests never block a new one.
	 */
	private async assertNoOpenCtcRequest(clientUserId: string, registryActId: string): Promise<void> {
		const [open] = await db
			.select({ referenceNo: documentReviewRequests.ctcReferenceNo })
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.clientUserId, clientUserId),
					eq(documentReviewRequests.ctcRegistryActId, registryActId),
					inArray(documentReviewRequests.ctcStage, [...CTC_OPEN_STAGES]),
					// RON-149: a closed review never blocks a new request, even before its stage is repaired.
					notInArray(documentReviewRequests.status, ["cancelled", "declined", "rejected"])
				)
			)
			.orderBy(desc(documentReviewRequests.createdAt))
			.limit(1)
		if (open) {
			throw new ORPCError("CONFLICT", {
				message: ctcOpenRequestConflictMessage(open.referenceNo),
			})
		}
	}

	private async buildCtcPrefill(
		clientUserId: string,
		source: CtcSourceRecord
	): Promise<CtcRecordPrefill> {
		const [[enp], [client]] = await Promise.all([
			db
				.select({
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
					npnCommissionNo: enpProfiles.npnCommissionNo,
				})
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, source.act.enpUserId))
				.limit(1),
			db
				.select({
					firstName: clientProfiles.firstName,
					middleName: clientProfiles.middleName,
					lastName: clientProfiles.lastName,
					phoneE164: clientProfiles.phoneE164,
					homeStreet: clientProfiles.homeStreet,
					barangay: clientProfiles.barangay,
					cityProvince: clientProfiles.cityProvince,
					email: users.email,
				})
				.from(clientProfiles)
				.innerJoin(users, eq(users.id, clientProfiles.userId))
				.where(eq(clientProfiles.userId, clientUserId))
				.limit(1),
		])
		return buildCtcRecordPrefill({
			act: source.act,
			entryNumber: source.entryNumber,
			enpName: enp ? formatEnpName(enp) : "ENP",
			commissionNo: enp?.npnCommissionNo ?? null,
			client: client ?? null,
		})
	}

	/** Every supporting file must be the principal's own upload made for this request's ENP. */
	private async assertCtcSupportingFilesOwned(
		clientUserId: string,
		files: CtcSupportingFilesStored
	): Promise<void> {
		const ids = ctcSupportingFileIds(files)
		const rows = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					inArray(fileObjects.id, ids),
					eq(fileObjects.ownerUserId, clientUserId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
		if (rows.length !== ids.length) {
			throw new ORPCError("BAD_REQUEST", {
				message: "One of the supporting files was not found. Upload it again.",
			})
		}
	}

	/**
	 * Fresh server-side copy of the record's sealed notarized PDF, stored byte for byte as the
	 * review file the ENP certifies. The original record is never modified.
	 */
	private async storeCtcSourceCopy(
		clientUserId: string,
		source: CtcSourceRecord
	): Promise<{ fileObjectId: string }> {
		const unavailable = new ORPCError("BAD_REQUEST", {
			message: CTC_INELIGIBLE_MESSAGES.pdf_unavailable,
			data: { ctcEligibility: "pdf_unavailable" },
		})
		const bytes = await this.loadCopyableCtcSourceBytes(source)
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, source.act.enpUserId))
			.limit(1)
		if (!enp?.subOrgId) throw unavailable
		return this.files.uploadNotarizedPdfBuffer({
			subOrgId: enp.subOrgId,
			ownerUserId: clientUserId,
			buffer: bytes,
			originalName: `CTC-source-${source.entryNumber || source.act.id}.pdf`,
			purpose: "appointment_attachment",
		})
	}

	async requestVoid(
		ctx: QlegalSessionContext | null,
		input: RequestVoidDocument
	): Promise<RegistryAct> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.assertClientAccess(ctx)
		return this.registry.requestVoidForClientDocument(ctx.userId, input)
	}

	async getCtcPaymentStatus(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<CtcPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.assertClientAccess(ctx)
		return this.ctcPayment.getPaymentStatus(ctx, requestId)
	}
}

function chunkArray<T>(items: T[], size: number): T[][] {
	const chunks: T[][] = []
	for (let i = 0; i < items.length; i += size) {
		chunks.push(items.slice(i, i + size))
	}
	return chunks
}
