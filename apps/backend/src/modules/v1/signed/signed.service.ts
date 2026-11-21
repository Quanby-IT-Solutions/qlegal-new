import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, exists, inArray, or, sql } from "drizzle-orm"

import type {
	CreateCtcPaymentResult,
	CtcPaymentStatus,
	EnbAccessRequest,
	MeetingPaymentBrands,
	RegistryAct,
	RequestCertifiedTrueCopy,
	RequestVoidDocument,
	SignedDocument,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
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
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { revealQsignDocumentPassword } from "@/modules/v1/qsign-document-access/lib/document-access-password"
import { findQsignDocumentAccessForDocuments } from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import { RegistryService } from "@/modules/v1/registry/registry.service"
import { dateToIsoOrEpoch } from "@/utils/safe-timestamp"

import { CtcPaymentService } from "./ctc-payment.service"
import { shouldRevealSignedDocumentPassword } from "./lib/signed-document-access"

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
					eq(
						meetingSignatureRequests.documentFileObjectId,
						appointmentDocuments.fileObjectId
					),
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
		private readonly notarizedPdfDelivery: NotarizedPdfDeliveryService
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
					qsKeys.set(key, {
						id: q.id,
						status: q.status,
						completedAt: q.completedAt,
						notarizedPdfEmailedAt: q.notarizedPdfEmailedAt,
						documentPassword: q.documentPassword?.trim() || null,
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
			// QuickSign seals keep the PDF password encrypted on the access row (not on the
			// project), so reveal it for the booking client and for invited principals,
			// like the ENB does for the ENP. The helper returns null when the key cannot
			// open it. Witnesses are not listed here and never receive the password.
			const viewerRelation =
				r.clientUserId === ctx.userId ? "owner" : "invited_signer"
			const documentPassword = shouldRevealSignedDocumentPassword(viewerRelation)
				? (qs?.documentPassword ??
					(qsignAccess ? revealQsignDocumentPassword(qsignAccess.passwordCiphertext) : null))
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
				voidRequest: meta?.voidRequest ?? null,
			})
		}

		out.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
		return out
	}

	async requestCertifiedTrueCopy(
		ctx: QlegalSessionContext | null,
		input: RequestCertifiedTrueCopy
	): Promise<EnbAccessRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.assertClientAccess(ctx)
		return this.registry.createPrincipalCertifiedTrueCopyRequest(ctx.userId, input)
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

	async listCtcPaymentBrands(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<MeetingPaymentBrands> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.assertClientAccess(ctx)
		return this.ctcPayment.listPaymentBrands(ctx, requestId)
	}

	async createCtcPayment(
		ctx: QlegalSessionContext | null,
		requestId: string,
		paymentOptionCode?: string
	): Promise<CreateCtcPaymentResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.assertClientAccess(ctx)
		return this.ctcPayment.createPayment(ctx, requestId, paymentOptionCode)
	}

	async simulateCtcPayment(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<CtcPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.assertClientAccess(ctx)
		return this.ctcPayment.simulatePayment(ctx, requestId)
	}
}

function chunkArray<T>(items: T[], size: number): T[][] {
	const chunks: T[][] = []
	for (let i = 0; i < items.length; i += size) {
		chunks.push(items.slice(i, i + size))
	}
	return chunks
}
