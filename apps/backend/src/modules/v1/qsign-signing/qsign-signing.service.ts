import { Injectable } from "@nestjs/common"
import type { Readable } from "node:stream"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, isNotNull, or, sql, type SQL } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"

import type { SigningField, SigningFieldInput, SigningScope } from "@repo/contracts"
import {
	appointments,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	signingAuditEvents,
	signingDocumentFields,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import type { FilesService } from "../files/files.service"
import { offPageMessage, placementAccess, signerBindingMessage } from "./qsign-signing.placement"

const SIGNED_URL_SECONDS = 300

type SignerRef = {
	id: string
	role: SigningFieldInput["role"]
	email: string | null
	userId: string | null
}

type AuthorizedDocument = {
	scope: SigningScope
	fileObjectId: string
	enpUserId: string
	signers: SignerRef[]
}

@Injectable()
export class QsignSigningService {
	constructor(private readonly filesService: FilesService) {}

	async getSigningDocument(userId: string, scope: SigningScope) {
		const document = await this.authorize(userId, scope)
		let signed: { url: string; expiresInSeconds: number }
		try {
			signed = await this.filesService.getSignedDownloadUrlById(
				document.fileObjectId,
				SIGNED_URL_SECONDS
			)
		} catch {
			throw new ORPCError("NOT_FOUND", { message: "The original PDF is not available." })
		}
		return {
			scope,
			fileObjectId: document.fileObjectId,
			url: signed.url,
			expiresInSeconds: signed.expiresInSeconds,
		}
	}

	async listSigningFields(userId: string, scope: SigningScope): Promise<SigningField[]> {
		await this.authorize(userId, scope)
		const rows = await db.select().from(signingDocumentFields).where(scopeFilter(scope))
		return rows.map(toSigningField)
	}

	async replaceSigningFields(userId: string, scope: SigningScope, fields: SigningFieldInput[]) {
		const document = await this.authorize(userId, scope)
		for (const field of fields) {
			const message = signerBindingMessage(scope, field, document.signers)
			if (message) throw new ORPCError("BAD_REQUEST", { message })
		}
		const pages = await this.readPageSizes(document.fileObjectId)
		const offPage = offPageMessage(fields, pages)
		if (offPage) throw new ORPCError("BAD_REQUEST", { message: offPage })

		const placedAt = new Date()
		let plotCompletedAt: string | null = null
		const stored = fields.map(field => ({
			id: crypto.randomUUID(),
			...fieldValues(scope, field),
			signedAt: null,
			signatureValue: null,
			signatureType: null,
			createdAt: placedAt,
			updatedAt: placedAt,
		}))

		await db.transaction(async tx => {
			// Lock the scope parent before deleting field rows. At READ COMMITTED a
			// DELETE does not see rows another transaction inserts after that DELETE
			// started, so two overlapping replaces would both commit and the union
			// would survive. The parent is the row ON DELETE CASCADE locks first
			// (the project, or the appointment for a meeting document), so taking it
			// here stays in that order. FEAT-005 must take this same lock before it
			// writes signature_value or signed_at.
			await lockSigningScope(tx, scope)
			const [signed] = await tx
				.select({ id: signingDocumentFields.id })
				.from(signingDocumentFields)
				.where(signedFieldFilter(scope))
				.limit(1)
			if (signed) {
				throw new ORPCError("CONFLICT", {
					message: "A field on this document is already signed, so the set cannot be replaced.",
				})
			}
			await tx.delete(signingDocumentFields).where(scopeFilter(scope))
			if (stored.length > 0) {
				await tx.insert(signingDocumentFields).values(stored)
			}
			await tx.insert(signingAuditEvents).values(
				stored.length > 0
					? stored.map(field => ({
							quicksignProjectId: scope.kind === "quicksign" ? scope.quicksignProjectId : null,
							appointmentId: scope.kind === "meeting" ? scope.appointmentId : null,
							documentFileObjectId: scope.kind === "meeting" ? scope.documentFileObjectId : null,
							actorUserId: userId,
							event: "field_placed" as const,
							metadata: {
								fieldId: field.id,
								role: field.role,
								type: field.type,
								page: field.page,
							},
							createdAt: placedAt,
						}))
					: [
							{
								quicksignProjectId: scope.kind === "quicksign" ? scope.quicksignProjectId : null,
								appointmentId: scope.kind === "meeting" ? scope.appointmentId : null,
								documentFileObjectId: scope.kind === "meeting" ? scope.documentFileObjectId : null,
								actorUserId: userId,
								event: "field_placed" as const,
								metadata: { cleared: true, count: 0 },
								createdAt: placedAt,
							},
						]
			)
			// QuickSign stamps plotCompletedAt even when the saved set is empty. A meeting
			// document uses the same marker the meeting screen already reads.
			const projectId =
				scope.kind === "quicksign"
					? scope.quicksignProjectId
					: await linkedMeetingProjectId(tx, scope, document.enpUserId)
			if (projectId) {
				await tx
					.update(quicksignProjects)
					.set({ plotCompletedAt: placedAt, updatedAt: placedAt })
					.where(eq(quicksignProjects.id, projectId))
				plotCompletedAt = placedAt.toISOString()
			}
			// A meeting with no linked quicksign project leaves plotCompletedAt null.
			// The meeting screen reads that column on the project row, so there is
			// nothing else to stamp and Sign Document stays gated.
		})

		return {
			fields: stored.map(field => toSigningField({ ...field, signedAt: null })),
			plotCompletedAt,
		}
	}

	private async authorize(userId: string, scope: SigningScope): Promise<AuthorizedDocument> {
		const document = await this.loadDocument(scope)
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const access = placementAccess({
			userId,
			email: user?.email ?? null,
			enpUserId: document.enpUserId,
			signers: document.signers,
		})
		if (access === "signer") {
			throw new ORPCError("FORBIDDEN", {
				message:
					"Signers cannot place fields. Only the owning ENP can do that in Notario.PH by Qlegal.",
			})
		}
		if (access === "forbidden") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the ENP who owns this document can place fields.",
			})
		}
		if (document.signingProvider !== "qsign") {
			throw new ORPCError("CONFLICT", {
				message: "This document is not using in-house signing in Notario.PH by Qlegal.",
			})
		}
		return document
	}

	private async loadDocument(
		scope: SigningScope
	): Promise<AuthorizedDocument & { signingProvider: string | null }> {
		if (scope.kind === "quicksign") {
			const [project] = await db
				.select({
					id: quicksignProjects.id,
					enpUserId: quicksignProjects.enpUserId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					signingProvider: quicksignProjects.signingProvider,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, scope.quicksignProjectId))
				.limit(1)
			if (!project) throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
			const signers = await db
				.select({
					id: quicksignSigners.id,
					role: quicksignSigners.role,
					email: quicksignSigners.email,
				})
				.from(quicksignSigners)
				.where(eq(quicksignSigners.projectId, project.id))
			return {
				scope,
				fileObjectId: project.documentFileObjectId,
				enpUserId: project.enpUserId,
				signingProvider: project.signingProvider,
				signers: signers.map(signer => ({
					id: signer.id,
					role: signer.role,
					email: signer.email,
					userId: null,
				})),
			}
		}

		const [appointment] = await db
			.select({ id: appointments.id, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, scope.appointmentId))
			.limit(1)
		if (!appointment) throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
		const requests = await db
			.select({
				id: meetingSignatureRequests.id,
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				signingProvider: meetingSignatureRequests.signingProvider,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, scope.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, scope.documentFileObjectId)
				)
			)
		if (requests.length === 0) {
			throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
		}
		const providers = new Set(requests.map(request => request.signingProvider))
		const signingProvider = providers.size === 1 ? requests[0]!.signingProvider : "mixed"
		return {
			scope,
			fileObjectId: scope.documentFileObjectId,
			enpUserId: appointment.enpUserId,
			signingProvider,
			signers: requests.map(request => ({
				id: request.id,
				role: request.signerRole,
				email: null,
				userId: request.signerUserId,
			})),
		}
	}

	private async readPageSizes(fileObjectId: string) {
		let opened: { stream: Readable }
		try {
			opened = await this.filesService.openDownloadStreamById(fileObjectId)
		} catch {
			throw new ORPCError("NOT_FOUND", { message: "The original PDF is not available." })
		}
		const bytes = await readStream(opened.stream)
		try {
			const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true })
			const pages = pdf.getPages().map(page => page.getSize())
			if (pages.length === 0) {
				throw new ORPCError("BAD_REQUEST", { message: "The document has no pages." })
			}
			return pages
		} catch (error) {
			if (error instanceof ORPCError) throw error
			throw new ORPCError("BAD_REQUEST", { message: "The document could not be read as a PDF." })
		}
	}
}

type SigningTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function linkedMeetingProjectId(
	tx: SigningTx,
	scope: Extract<SigningScope, { kind: "meeting" }>,
	enpUserId: string
): Promise<string | null> {
	const [byAppointmentDoc] = await tx
		.select({ id: quicksignProjects.id })
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.appointmentId, scope.appointmentId),
				eq(quicksignProjects.documentFileObjectId, scope.documentFileObjectId)
			)
		)
		.orderBy(
			desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
			desc(quicksignProjects.updatedAt)
		)
		.limit(1)
	if (byAppointmentDoc) return byAppointmentDoc.id

	const [byAppointment] = await tx
		.select({
			id: quicksignProjects.id,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
		})
		.from(quicksignProjects)
		.where(eq(quicksignProjects.appointmentId, scope.appointmentId))
		.orderBy(
			desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
			desc(quicksignProjects.createdAt)
		)
		.limit(1)
	if (byAppointment?.documentFileObjectId === scope.documentFileObjectId) return byAppointment.id

	const [byEnpFile] = await tx
		.select({ id: quicksignProjects.id })
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.enpUserId, enpUserId),
				eq(quicksignProjects.documentFileObjectId, scope.documentFileObjectId)
			)
		)
		.orderBy(
			desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
			desc(quicksignProjects.updatedAt)
		)
		.limit(1)
	return byEnpFile?.id ?? null
}

async function lockSigningScope(tx: SigningTx, scope: SigningScope) {
	if (scope.kind === "quicksign") {
		const [row] = await tx
			.select({ id: quicksignProjects.id })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, scope.quicksignProjectId))
			.for("update")
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
		return
	}
	const [row] = await tx
		.select({ id: appointments.id })
		.from(appointments)
		.where(eq(appointments.id, scope.appointmentId))
		.for("update")
		.limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
}

function scopeFilter(scope: SigningScope): SQL {
	if (scope.kind === "quicksign") {
		return eq(signingDocumentFields.quicksignProjectId, scope.quicksignProjectId)
	}
	return and(
		eq(signingDocumentFields.appointmentId, scope.appointmentId),
		eq(signingDocumentFields.documentFileObjectId, scope.documentFileObjectId)
	)!
}

function signedFieldFilter(scope: SigningScope): SQL {
	return and(
		scopeFilter(scope),
		or(isNotNull(signingDocumentFields.signedAt), isNotNull(signingDocumentFields.signatureValue))
	)!
}

function fieldValues(scope: SigningScope, field: SigningFieldInput) {
	return {
		quicksignProjectId: scope.kind === "quicksign" ? scope.quicksignProjectId : null,
		appointmentId: scope.kind === "meeting" ? scope.appointmentId : null,
		documentFileObjectId: scope.kind === "meeting" ? scope.documentFileObjectId : null,
		quicksignSignerId: field.quicksignSignerId ?? null,
		signerUserId: field.signerUserId ?? null,
		role: field.role,
		type: field.type,
		page: field.page,
		x: field.x,
		y: field.y,
		width: field.width,
		height: field.height,
		rotation: field.rotation,
		label: field.label ?? null,
	}
}

function toSigningField(row: {
	id: string
	role: SigningField["role"]
	type: SigningField["type"]
	quicksignSignerId: string | null
	signerUserId: string | null
	label: string | null
	page: number
	x: number
	y: number
	width: number
	height: number
	rotation: number
	signedAt: Date | null
}): SigningField {
	const rotation =
		row.rotation === 90 || row.rotation === 180 || row.rotation === 270 ? row.rotation : 0
	return {
		id: row.id,
		role: row.role,
		type: row.type,
		quicksignSignerId: row.quicksignSignerId,
		signerUserId: row.signerUserId,
		label: row.label,
		page: row.page,
		x: row.x,
		y: row.y,
		width: row.width,
		height: row.height,
		rotation,
		signed: row.signedAt !== null,
	}
}

async function readStream(stream: Readable): Promise<Uint8Array> {
	const chunks: Buffer[] = []
	for await (const chunk of stream) {
		chunks.push(asBuffer(chunk))
	}
	return new Uint8Array(Buffer.concat(chunks))
}

function asBuffer(chunk: unknown): Buffer {
	if (typeof chunk === "string") return Buffer.from(chunk)
	if (chunk instanceof Uint8Array) return Buffer.from(chunk)
	throw new ORPCError("BAD_REQUEST", { message: "The document could not be read as a PDF." })
}
