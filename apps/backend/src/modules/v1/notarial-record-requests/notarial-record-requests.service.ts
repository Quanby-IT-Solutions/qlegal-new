import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNull, notInArray } from "drizzle-orm"

import {
	buildInspectionRequestLetter,
	buildReproductionRequestLetter,
	NOTARIAL_RECORD_REQUEST_CLOSED_STATUSES,
	notarialRecordDocumentFilename,
	type DeepPartial,
	type InspectionRequestLetterFields,
	type NotarialRecordDocumentKind,
	type NotarialRecordDocumentPdf,
	type NotarialRecordPrefill,
	type NotarialRecordRef,
	type NotarialRecordRequestDetail,
	type NotarialRecordRequestKind,
	type NotarialRecordRequestStatus,
	type NotarialRecordRequestSummary,
	type ReproductionRequestLetterFields,
	type SubmitInspectionRequest,
	type SubmitNotarialRecordRequestResult,
	type SubmitReproductionRequest,
} from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	enpProfiles,
	fileObjects,
	notarialRecordRequests,
	users,
	type NotarialRecordRequestLetterStored,
	type NotarialRecordRequestSupportingFiles,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { RegistryService } from "@/modules/v1/registry/registry.service"
import { secretaryCanViewForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import { dateToIsoOrEpoch } from "@/utils/safe-timestamp"

import { renderNotarialRecordPdf } from "./lib/notarial-record-documents"
import {
	buildNotarialRecordPrefill,
	newNotarialRecordReferenceNo,
	normalizeNotarialSupportingFiles,
	notarialRecordAvailableDocuments,
	notarialRecordViewerRole,
	notarialSupportingFileIds,
	toInspectionLetterFields,
	toReproductionLetterFields,
} from "./lib/notarial-record-request"
import {
	notarialRecordStepEmails,
	type NotarialRecordStep,
} from "./lib/notarial-record-step-emails"

type RequestRow = typeof notarialRecordRequests.$inferSelect
type SourceRecord = Awaited<ReturnType<RegistryService["resolveCtcSourceRecord"]>>

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "ENP"
}

const KIND_LABEL: Record<NotarialRecordRequestKind, string> = {
	inspection: "Inspection",
	reproduction: "Reproduction",
}

/**
 * RON-142 — Inspection (Template A) and Reproduction (Template B) requests about an existing ENB
 * entry. Only the record's principal starts one, from Notarized; it goes only to the ENP on the
 * registry act and is never offered to the ENP pool.
 */
@Injectable()
export class NotarialRecordRequestsService {
	private readonly logger = new Logger(NotarialRecordRequestsService.name)

	constructor(
		private readonly registry: RegistryService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	/** RON-144: record details for the request form, from the chosen ENB record. */
	async getPrefill(
		ctx: QlegalSessionContext | null,
		input: NotarialRecordRef
	): Promise<NotarialRecordPrefill> {
		const userId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		const source = await this.registry.resolveCtcSourceRecord(userId, input)
		return this.buildPrefill(userId, source, input.appointmentId)
	}

	/**
	 * RON-144: submit an e-signed Third-Party Request for Scheduled Inspection. Section II comes
	 * from the record, never the client. One open request per record per kind.
	 */
	async submitInspection(
		ctx: QlegalSessionContext | null,
		input: SubmitInspectionRequest
	): Promise<SubmitNotarialRecordRequestResult> {
		const clientUserId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		await this.assertIdentityVerified(clientUserId, "an inspection")
		const ref = { appointmentId: input.appointmentId, documentFileId: input.documentFileId }
		const source = await this.registry.resolveCtcSourceRecord(clientUserId, ref)
		await this.assertNoOpenRequest(clientUserId, source.act.id, "inspection")

		const supportingFiles = normalizeNotarialSupportingFiles(input.supportingFiles)
		await this.assertSupportingFilesOwned(clientUserId, supportingFiles)

		const prefill = await this.buildPrefill(clientUserId, source, input.appointmentId)
		const signedAt = new Date().toISOString()
		const fields = toInspectionLetterFields(input.letter, prefill, signedAt)
		return this.createRequest({
			kind: "inspection",
			clientUserId,
			source,
			appointmentId: input.appointmentId,
			documentTitle: prefill.documentTitle,
			letter: {
				fields: fields as unknown as Record<string, unknown>,
				signature: {
					imageDataUrl: input.signature.imageDataUrl,
					signatureType: input.signature.signatureType,
				},
				signedAt,
			},
			supportingFiles,
			requesterName: fields.requester.fullName,
		})
	}

	/**
	 * RON-145: submit an e-signed Request for Reproduction, Copy, and Verification. Section I comes
	 * from the record; the THROUGH line is printed only and never routed. One open request per
	 * record per kind.
	 */
	async submitReproduction(
		ctx: QlegalSessionContext | null,
		input: SubmitReproductionRequest
	): Promise<SubmitNotarialRecordRequestResult> {
		const clientUserId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		await this.assertIdentityVerified(clientUserId, "a reproduction")
		const ref = { appointmentId: input.appointmentId, documentFileId: input.documentFileId }
		const source = await this.registry.resolveCtcSourceRecord(clientUserId, ref)
		await this.assertNoOpenRequest(clientUserId, source.act.id, "reproduction")

		const supportingFiles = normalizeNotarialSupportingFiles(input.supportingFiles)
		await this.assertSupportingFilesOwned(clientUserId, supportingFiles)

		const prefill = await this.buildPrefill(clientUserId, source, input.appointmentId)
		const signedAt = new Date().toISOString()
		const fields = toReproductionLetterFields(input.letter, prefill, signedAt)
		return this.createRequest({
			kind: "reproduction",
			clientUserId,
			source,
			appointmentId: input.appointmentId,
			documentTitle: prefill.documentTitle,
			letter: {
				fields: fields as unknown as Record<string, unknown>,
				signature: {
					imageDataUrl: input.signature.imageDataUrl,
					signatureType: input.signature.signatureType,
				},
				signedAt,
			},
			supportingFiles,
			requesterName: fields.requestingPartyName,
		})
	}

	/** RON-144: the principal's own requests, newest first. */
	async listMine(ctx: QlegalSessionContext | null): Promise<NotarialRecordRequestSummary[]> {
		const userId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		const rows = await db
			.select()
			.from(notarialRecordRequests)
			.where(eq(notarialRecordRequests.clientUserId, userId))
			.orderBy(desc(notarialRecordRequests.createdAt))
			.limit(200)
		return rows.map(row => this.toSummary(row))
	}

	/** RON-144: one request, for the principal, the originating ENP or their secretary. */
	async get(ctx: QlegalSessionContext | null, id: string): Promise<NotarialRecordRequestDetail> {
		const userId = this.requireUser(ctx)
		const { row, viewerRole } = await this.loadForViewer(userId, id)
		const stored = row.letter
		return {
			...this.toSummary(row),
			viewerRole,
			letterFields: stored.fields,
			signedAt: stored.signedAt,
			supportingFiles: row.supportingFiles,
			availableDocuments: notarialRecordAvailableDocuments(row),
			history: row.history.map(entry => ({
				at: entry.at,
				status: entry.status,
				note: entry.note ?? null,
			})),
		}
	}

	/** RON-148: a request letter or notice as the branded PDF. */
	async getDocumentPdf(
		ctx: QlegalSessionContext | null,
		input: { id: string; document: NotarialRecordDocumentKind }
	): Promise<NotarialRecordDocumentPdf> {
		const userId = this.requireUser(ctx)
		const { row } = await this.loadForViewer(userId, input.id)
		if (!notarialRecordAvailableDocuments(row).includes(input.document)) {
			throw new ORPCError("NOT_FOUND", { message: "This document is not available yet" })
		}
		const buffer = await this.renderDocument(row, input.document)
		return {
			filename: notarialRecordDocumentFilename(input.document, row.referenceNo),
			base64: buffer.toString("base64"),
		}
	}

	// ── internals ────────────────────────────────────────────────────────────────────────────

	private requireUser(ctx: QlegalSessionContext | null): string {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return ctx.userId
	}

	/** Same rule as Notarized: clients (and ENPs booking as principals) only. */
	private async assertPrincipalAccess(ctx: QlegalSessionContext): Promise<void> {
		if (ctx.role === "client" || ctx.role === "enp") return
		if (ctx.role === "admin" || ctx.role === "super_admin" || ctx.role === "sub_org_admin") {
			throw new ORPCError("FORBIDDEN", {
				message: "Inspection and reproduction requests are available to principals only",
			})
		}
		const [clientRow] = await db
			.select({ userId: clientProfiles.userId })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, ctx.userId))
			.limit(1)
		if (!clientRow) {
			throw new ORPCError("FORBIDDEN", {
				message: "Inspection and reproduction requests are available to principals only",
			})
		}
	}

	private async assertIdentityVerified(clientUserId: string, what: string): Promise<void> {
		const [client] = await db
			.select({ identityStatus: clientProfiles.identityStatus })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, clientUserId))
			.limit(1)
		if (client?.identityStatus !== "verified") {
			throw new ORPCError("FORBIDDEN", {
				message: `Complete identity verification on your Profile before requesting ${what}`,
			})
		}
	}

	private async assertNoOpenRequest(
		clientUserId: string,
		registryActId: string,
		kind: NotarialRecordRequestKind
	): Promise<void> {
		const open = await db
			.select({ id: notarialRecordRequests.id })
			.from(notarialRecordRequests)
			.where(
				and(
					eq(notarialRecordRequests.clientUserId, clientUserId),
					eq(notarialRecordRequests.registryActId, registryActId),
					eq(notarialRecordRequests.kind, kind),
					notInArray(notarialRecordRequests.status, [...NOTARIAL_RECORD_REQUEST_CLOSED_STATUSES])
				)
			)
			.limit(1)
		if (open.length > 0) {
			throw new ORPCError("CONFLICT", {
				message: `You already have an open ${KIND_LABEL[kind]} request for this document`,
			})
		}
	}

	/** Every supporting file must be the principal's own upload made for this request's ENP. */
	private async assertSupportingFilesOwned(
		clientUserId: string,
		files: NotarialRecordRequestSupportingFiles
	): Promise<void> {
		const ids = notarialSupportingFileIds(files)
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

	private async buildPrefill(
		clientUserId: string,
		source: SourceRecord,
		appointmentId: string
	): Promise<NotarialRecordPrefill> {
		const [[enp], [client], [apt]] = await Promise.all([
			db
				.select({
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
					npnCommissionNo: enpProfiles.npnCommissionNo,
					notaryAddress: enpProfiles.notaryAddress,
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
			db
				.select({ sessionMode: appointments.sessionMode })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1),
		])
		return buildNotarialRecordPrefill({
			act: source.act,
			entryNumber: source.entryNumber,
			documentTitle: source.documentDisplayName || source.act.title,
			sessionMode: apt?.sessionMode ?? null,
			enp: {
				name: enp ? formatEnpName(enp) : "ENP",
				commissionNo: enp?.npnCommissionNo ?? null,
				address: enp?.notaryAddress ?? null,
			},
			client: client ?? null,
		})
	}

	private async createRequest(args: {
		kind: NotarialRecordRequestKind
		clientUserId: string
		source: SourceRecord
		appointmentId: string
		documentTitle: string
		letter: NotarialRecordRequestLetterStored
		supportingFiles: NotarialRecordRequestSupportingFiles
		requesterName: string
	}): Promise<SubmitNotarialRecordRequestResult> {
		const now = new Date()
		const status: NotarialRecordRequestStatus = "received"
		let row: RequestRow | undefined
		// Reference numbers are random; retry on the rare unique clash.
		for (let attempt = 0; attempt < 3 && !row; attempt++) {
			try {
				;[row] = await db
					.insert(notarialRecordRequests)
					.values({
						kind: args.kind,
						status,
						referenceNo: newNotarialRecordReferenceNo(args.kind, now),
						clientUserId: args.clientUserId,
						enpUserId: args.source.act.enpUserId,
						registryActId: args.source.act.id,
						appointmentId: args.appointmentId,
						documentFileId: args.source.documentFileId,
						documentTitle: args.documentTitle,
						letter: args.letter,
						supportingFiles: args.supportingFiles,
						history: [{ at: now.toISOString(), status, byUserId: args.clientUserId }],
					})
					.returning()
			} catch (err) {
				if (attempt === 2 || !String((err as Error)?.message ?? "").includes("reference_no")) {
					throw err
				}
			}
		}
		if (!row)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not save the request" })
		await this.sendStepEmails(row, "submitted", args.requesterName)
		return { id: row.id, kind: args.kind, referenceNo: row.referenceNo, status }
	}

	/** Step emails with the matching document attached. A send failure never fails the step. */
	private async sendStepEmails(
		row: RequestRow,
		step: NotarialRecordStep,
		principalName: string
	): Promise<void> {
		try {
			const emails = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(inArray(users.id, [row.clientUserId, row.enpUserId]))
			const emailOf = (id: string) => emails.find(u => u.id === id)?.email ?? null
			const messages = notarialRecordStepEmails(step, {
				kind: row.kind,
				requestId: row.id,
				referenceNo: row.referenceNo,
				documentTitle: row.documentTitle,
				principalName,
				principalEmail: emailOf(row.clientUserId),
				enpEmail: emailOf(row.enpUserId),
				appUrl: publicAppUrl(),
			})
			const pdfs = new Map<NotarialRecordDocumentKind, Buffer>()
			for (const message of messages) {
				try {
					const attachments = []
					if (message.attachment) {
						let pdf = pdfs.get(message.attachment)
						if (!pdf) {
							pdf = await this.renderDocument(row, message.attachment)
							pdfs.set(message.attachment, pdf)
						}
						attachments.push({
							filename: notarialRecordDocumentFilename(message.attachment, row.referenceNo),
							content: pdf,
							contentType: "application/pdf",
						})
					}
					await this.email.sendTransactional(message.to, message.template, message.vars, {
						attachments,
					})
				} catch (err) {
					this.logger.warn(
						`Notarial record email ${message.template} for ${row.referenceNo} failed: ${String(err)}`
					)
				}
			}
		} catch (err) {
			this.logger.warn(`Notarial record emails for ${row.referenceNo} failed: ${String(err)}`)
		}
	}

	private async renderDocument(
		row: RequestRow,
		document: NotarialRecordDocumentKind
	): Promise<Buffer> {
		const stored = row.letter
		switch (document) {
			case "inspection_request":
				return renderNotarialRecordPdf(
					buildInspectionRequestLetter(stored.fields as DeepPartial<InspectionRequestLetterFields>),
					{ signatureImageDataUrl: stored.signature.imageDataUrl }
				)
			case "reproduction_request":
				return renderNotarialRecordPdf(
					buildReproductionRequestLetter(
						stored.fields as DeepPartial<ReproductionRequestLetterFields>
					),
					{ signatureImageDataUrl: stored.signature.imageDataUrl }
				)
			default:
				throw new ORPCError("NOT_FOUND", { message: "This document is not available yet" })
		}
	}

	private async loadForViewer(
		userId: string,
		id: string
	): Promise<{ row: RequestRow; viewerRole: NotarialRecordRequestDetail["viewerRole"] }> {
		const [row] = await db
			.select()
			.from(notarialRecordRequests)
			.where(eq(notarialRecordRequests.id, id))
			.limit(1)
		const notFound = new ORPCError("NOT_FOUND", { message: "Request not found" })
		if (!row) throw notFound
		const isParty = userId === row.clientUserId || userId === row.enpUserId
		const viewerRole = notarialRecordViewerRole({
			viewerUserId: userId,
			clientUserId: row.clientUserId,
			enpUserId: row.enpUserId,
			secretaryCanView: isParty ? false : await secretaryCanViewForEnp(userId, row.enpUserId),
		})
		if (!viewerRole) throw notFound
		return { row, viewerRole }
	}

	private toSummary(row: RequestRow): NotarialRecordRequestSummary {
		const fields = row.letter.fields as {
			requester?: { fullName?: string }
			requestingPartyName?: string
		}
		return {
			id: row.id,
			kind: row.kind,
			referenceNo: row.referenceNo,
			status: row.status as NotarialRecordRequestStatus,
			registryActId: row.registryActId,
			appointmentId: row.appointmentId,
			documentFileId: row.documentFileId,
			documentTitle: row.documentTitle,
			requesterName: fields.requester?.fullName ?? fields.requestingPartyName ?? "",
			createdAt: dateToIsoOrEpoch(row.createdAt),
			updatedAt: dateToIsoOrEpoch(row.updatedAt),
		}
	}
}
