import { Injectable, NotFoundException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { and, asc, count, desc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm"
import type { Response } from "express"

import {
	appointmentDocuments,
	appointments,
	enpProfiles,
	fileObjects,
	quicksignProjects,
	registryActs,
	users,
} from "@repo/db/schema"

import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"
import { deriveEnpCommissionRecordStatus } from "@/modules/v1/auth-profile/lib/derive-enp-commission-record-status"
import { normalizeScCommissionStatus } from "@/modules/v1/auth-profile/lib/enp-commission-validation"
import { FilesService } from "@/modules/v1/files/files.service"

type ComplianceFilter = V1Inputs["complianceAudit"]["listCommissionRecords"]
type CommissionRecord = V1Outputs["complianceAudit"]["listCommissionRecords"][number]
type EnbSummary = V1Outputs["complianceAudit"]["listEnbs"][number]
type EnbInspectFilter = V1Inputs["complianceAudit"]["inspectEnb"]
type EnbInspectResult = V1Outputs["complianceAudit"]["inspectEnb"]
type RequestEnbCopyInput = V1Inputs["complianceAudit"]["requestEnbCopy"]
type RequestEnbCopyResult = V1Outputs["complianceAudit"]["requestEnbCopy"]
type NotarizedDocument = V1Outputs["complianceAudit"]["listNotarizedDocuments"][number]
type AvRecording = V1Outputs["complianceAudit"]["listAvRecordings"][number]
type NotarizedDocumentRow = {
	id: string
	enpUserId: string
	enpName: string
	actNumber: string
	actType: NotarizedDocument["actType"]
	title: string
	bookNo: string | null
	pageNo: string | null
	executedAt: Date
	scStatus: NotarizedDocument["scStatus"]
	documentUrl: string | null
	description: string | null
	quicksignProjectId: string | null
	quicksignStatus: string | null
	quicksignCompletedAt: Date | null
	notarizedFileObjectId: string | null
	appointmentId: string | null
	appointmentStatus: string | null
	enbSigningStatus: string | null
}

function iso(value: Date | string | null | undefined): string | null {
	if (!value) return null
	if (value instanceof Date) return value.toISOString()
	return new Date(value).toISOString()
}

function dateRangeConditions(
	filter: Pick<ComplianceFilter, "dateRange">,
	column: typeof registryActs.executedAt
) {
	const conditions = []
	if (filter.dateRange?.from) conditions.push(gte(column, new Date(filter.dateRange.from)))
	if (filter.dateRange?.to) conditions.push(lte(column, new Date(filter.dateRange.to)))
	return conditions
}

function fullName(row: Pick<typeof enpProfiles.$inferSelect, "firstName" | "lastName" | "prefix">) {
	return [row.prefix, row.firstName, row.lastName].filter(Boolean).join(" ")
}

function pagination(filter: ComplianceFilter): { limit: number; offset: number } {
	return {
		limit: Number(filter.limit ?? 50),
		offset: Number(filter.offset ?? 0),
	}
}

const MEETING_FILE_PREFIX = "qlegal-file:"

const registryMeetingFileIdSql = sql<string>`nullif(split_part(split_part(${registryActs.description}, ${MEETING_FILE_PREFIX}, 2), '|', 1), '')`

function resolvedAppointmentIdSql() {
	return sql<
		string | null
	>`coalesce(${quicksignProjects.appointmentId}, ${registryActs.appointmentId})`
}

function meetingFileIdFromDescription(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	for (const segment of description.split("|")) {
		const trimmed = segment.trim()
		if (trimmed.startsWith(MEETING_FILE_PREFIX)) {
			return trimmed.slice(MEETING_FILE_PREFIX.length).trim() || null
		}
	}
	return null
}

function mapNotarizedDocumentRow(
	row: NotarizedDocumentRow,
	opts?: { storageReadable?: boolean }
): NotarizedDocument {
	const documentFileObjectId = meetingFileIdFromDescription(row.description)
	let viewability = notarizedDocumentViewability({
		documentFileObjectId,
		quicksignProjectId: row.quicksignProjectId,
		quicksignStatus: row.quicksignStatus,
		quicksignCompletedAt: row.quicksignCompletedAt,
		notarizedFileObjectId: row.notarizedFileObjectId,
		appointmentId: row.appointmentId,
		appointmentStatus: row.appointmentStatus,
		enbSigningStatus: row.enbSigningStatus,
	})
	if (viewability.canViewDocument && opts?.storageReadable === false) {
		viewability = {
			canViewDocument: false,
			notViewableReason:
				"The archived PDF is not a readable completed DocOnChain notarized PDF in the current storage.",
		}
	}
	return {
		id: row.id,
		enpUserId: row.enpUserId,
		enpName: row.enpName,
		actNumber: row.actNumber,
		actType: row.actType,
		title: row.title,
		bookNo: row.bookNo,
		pageNo: row.pageNo,
		executedAt: row.executedAt.toISOString(),
		scStatus: row.scStatus,
		hasDocument: Boolean(row.documentUrl?.trim()) || Boolean(documentFileObjectId),
		documentFileObjectId,
		canViewDocument: viewability.canViewDocument,
		notViewableReason: viewability.notViewableReason,
	}
}

function notarizedDocumentViewability(row: {
	documentFileObjectId: string | null
	quicksignProjectId: string | null
	quicksignStatus: string | null
	quicksignCompletedAt: Date | null
	notarizedFileObjectId: string | null
	appointmentId: string | null
	appointmentStatus: string | null
	enbSigningStatus: string | null
}): { canViewDocument: boolean; notViewableReason: string | null } {
	if (!row.documentFileObjectId) {
		return {
			canViewDocument: false,
			notViewableReason: "No meeting document is linked to this registry act.",
		}
	}
	if (!row.quicksignProjectId) {
		return {
			canViewDocument: false,
			notViewableReason: "No QuickSign project is linked to this registry act.",
		}
	}
	if (!row.appointmentId) {
		return {
			canViewDocument: false,
			notViewableReason: "No notarization session is linked to this QuickSign project.",
		}
	}
	if (row.enbSigningStatus !== "completed") {
		const status = row.enbSigningStatus ?? "missing"
		return {
			canViewDocument: false,
			notViewableReason: `The principal has not completed ENB signing yet. ENB status: ${status}.`,
		}
	}
	if (row.quicksignStatus !== "completed" || !row.quicksignCompletedAt) {
		const status = row.quicksignStatus ?? "missing"
		return {
			canViewDocument: false,
			notViewableReason: `QuickSign is not completed yet. QuickSign status: ${status}.`,
		}
	}
	if (!row.notarizedFileObjectId) {
		return { canViewDocument: true, notViewableReason: null }
	}
	return { canViewDocument: true, notViewableReason: null }
}

/** Read-only compliance datasets for GF-16/GF-26 data sharing. */
@Injectable()
export class ComplianceAuditService {
	constructor(
		private readonly files: FilesService,
		private readonly notarizedArchive: NotarizedPdfArchiveService
	) {}

	async listCommissionRecords(filter: ComplianceFilter): Promise<CommissionRecord[]> {
		const conditions = []
		if (filter.enpUserId) conditions.push(eq(enpProfiles.userId, filter.enpUserId))
		const { limit, offset } = pagination(filter)

		const rows = await db
			.select({
				enpUserId: enpProfiles.userId,
				enpName: sql<string>`concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName})`,
				email: users.email,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				ptrNo: enpProfiles.ptrNo,
				ibpNo: enpProfiles.ibpNo,
				notaryAddress: enpProfiles.notaryAddress,
				certificateStatus: enpProfiles.certificateStatus,
				scCommissionStatus: enpProfiles.scCommissionStatus,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(conditions.length ? and(...conditions) : undefined)
			.limit(limit)
			.offset(offset)

		return rows.map(row => ({
			enpUserId: row.enpUserId,
			enpName: row.enpName,
			email: row.email,
			npnCommissionNo: row.npnCommissionNo,
			commissionValidUntil: iso(row.commissionValidUntil),
			ptrNo: row.ptrNo,
			ibpNo: row.ibpNo,
			notaryAddress: row.notaryAddress,
			scCommissionStatus: row.scCommissionStatus
				? (normalizeScCommissionStatus(
						row.scCommissionStatus
					) as CommissionRecord["scCommissionStatus"])
				: null,
			commissionStatus: deriveEnpCommissionRecordStatus(row),
		}))
	}

	async inspectEnb(filter: EnbInspectFilter): Promise<EnbInspectResult> {
		const summary = await this.resolveEnbBook(filter.enpUserId, filter.bookNo)
		if (!summary) {
			throw new NotFoundException(
				`Electronic Notarial Book not found for ENP ${filter.enpUserId} book ${filter.bookNo}`
			)
		}

		const conditions = [
			eq(registryActs.enpUserId, filter.enpUserId),
			eq(registryActs.bookNo, filter.bookNo),
			...dateRangeConditions(filter, registryActs.executedAt),
		]
		const { limit, offset } = pagination(filter)

		const rows = await db
			.select({
				id: registryActs.id,
				actNumber: registryActs.actNumber,
				actType: registryActs.actType,
				title: registryActs.title,
				parties: registryActs.parties,
				executedAt: registryActs.executedAt,
				bookNo: registryActs.bookNo,
				pageNo: registryActs.pageNo,
				feePhp: registryActs.feePhp,
				scStatus: registryActs.scStatus,
				documentUrl: registryActs.documentUrl,
			})
			.from(registryActs)
			.where(and(...conditions))
			.orderBy(asc(registryActs.executedAt), asc(registryActs.actNumber))
			.limit(limit)
			.offset(offset)

		return {
			...summary,
			entries: rows.map(row => ({
				id: row.id,
				actNumber: row.actNumber,
				actType: row.actType,
				title: row.title,
				parties: row.parties,
				executedAt: row.executedAt.toISOString(),
				bookNo: row.bookNo,
				pageNo: row.pageNo,
				feePhp: row.feePhp,
				scStatus: row.scStatus,
				hasDocument: Boolean(row.documentUrl),
			})),
		}
	}

	async requestEnbCopy(input: RequestEnbCopyInput): Promise<RequestEnbCopyResult> {
		const inspect = await this.inspectEnb(input)
		return {
			...inspect,
			requestId: randomUUID(),
			requestedAt: new Date().toISOString(),
			virtualCopy: true,
		}
	}

	private async resolveEnbBook(enpUserId: string, bookNo: string) {
		const conditions = [
			eq(registryActs.enpUserId, enpUserId),
			eq(registryActs.bookNo, bookNo),
			isNotNull(registryActs.bookNo),
		]
		const [row] = await db
			.select({
				enpUserId: registryActs.enpUserId,
				enpName: sql<string>`concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName})`,
				bookNo: registryActs.bookNo,
				actCount: count(registryActs.id),
				firstActAt: sql<Date | null>`min(${registryActs.executedAt})`,
				lastActAt: sql<Date | null>`max(${registryActs.executedAt})`,
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.where(and(...conditions))
			.groupBy(
				registryActs.enpUserId,
				enpProfiles.prefix,
				enpProfiles.firstName,
				enpProfiles.lastName,
				registryActs.bookNo
			)
			.limit(1)

		if (!row?.bookNo) return null
		return {
			enpUserId: row.enpUserId,
			enpName: row.enpName,
			bookNo: row.bookNo,
			actCount: Number(row.actCount),
			firstActAt: iso(row.firstActAt),
			lastActAt: iso(row.lastActAt),
		}
	}

	async listEnbs(filter: ComplianceFilter): Promise<EnbSummary[]> {
		const conditions = [isNotNull(registryActs.bookNo)]
		if (filter.enpUserId) conditions.push(eq(registryActs.enpUserId, filter.enpUserId))
		if (filter.bookNo) conditions.push(eq(registryActs.bookNo, filter.bookNo))
		const { limit, offset } = pagination(filter)

		const rows = await db
			.select({
				enpUserId: registryActs.enpUserId,
				enpName: sql<string>`concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName})`,
				bookNo: registryActs.bookNo,
				actCount: count(registryActs.id),
				firstActAt: sql<Date | null>`min(${registryActs.executedAt})`,
				lastActAt: sql<Date | null>`max(${registryActs.executedAt})`,
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.where(and(...conditions))
			.groupBy(
				registryActs.enpUserId,
				enpProfiles.prefix,
				enpProfiles.firstName,
				enpProfiles.lastName,
				registryActs.bookNo
			)
			.limit(limit)
			.offset(offset)

		return rows.map(row => ({
			enpUserId: row.enpUserId,
			enpName: row.enpName,
			bookNo: row.bookNo ?? "",
			actCount: Number(row.actCount),
			firstActAt: iso(row.firstActAt),
			lastActAt: iso(row.lastActAt),
		}))
	}

	async listNotarizedDocuments(filter: ComplianceFilter): Promise<NotarizedDocument[]> {
		const conditions = [...dateRangeConditions(filter, registryActs.executedAt)]
		if (filter.enpUserId) conditions.push(eq(registryActs.enpUserId, filter.enpUserId))
		if (filter.bookNo) conditions.push(eq(registryActs.bookNo, filter.bookNo))
		if (filter.scStatus) conditions.push(eq(registryActs.scStatus, filter.scStatus))
		const { limit, offset } = pagination(filter)
		const rawLimit = Math.max(200, limit + offset)
		const resolvedAppointmentId = resolvedAppointmentIdSql()

		const rows = await db
			.select({
				id: registryActs.id,
				enpUserId: registryActs.enpUserId,
				enpName: sql<string>`concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName})`,
				actNumber: registryActs.actNumber,
				actType: registryActs.actType,
				title: registryActs.title,
				bookNo: registryActs.bookNo,
				pageNo: registryActs.pageNo,
				executedAt: registryActs.executedAt,
				scStatus: registryActs.scStatus,
				documentUrl: registryActs.documentUrl,
				description: registryActs.description,
				quicksignProjectId: quicksignProjects.id,
				quicksignStatus: quicksignProjects.status,
				quicksignCompletedAt: quicksignProjects.completedAt,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				appointmentId: resolvedAppointmentId,
				appointmentStatus: appointments.status,
				enbSigningStatus: appointments.enbSigningStatus,
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.leftJoin(
				quicksignProjects,
				and(
					eq(quicksignProjects.documentFileObjectId, registryMeetingFileIdSql),
					eq(quicksignProjects.enpUserId, registryActs.enpUserId)
				)
			)
			.leftJoin(appointments, eq(appointments.id, resolvedAppointmentId))
			.where(conditions.length ? and(...conditions) : undefined)
			.orderBy(desc(registryActs.executedAt), desc(registryActs.createdAt))
			.limit(rawLimit)

		const mapped = await Promise.all(rows.map(row => this.mapNotarizedDocumentRowWithStorage(row)))
		return mapped.slice(offset, offset + limit)
	}

	async getNotarizedDocument(id: string): Promise<NotarizedDocument> {
		const resolvedAppointmentId = resolvedAppointmentIdSql()
		const [row] = await db
			.select({
				id: registryActs.id,
				enpUserId: registryActs.enpUserId,
				enpName: sql<string>`concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName})`,
				actNumber: registryActs.actNumber,
				actType: registryActs.actType,
				title: registryActs.title,
				bookNo: registryActs.bookNo,
				pageNo: registryActs.pageNo,
				executedAt: registryActs.executedAt,
				scStatus: registryActs.scStatus,
				documentUrl: registryActs.documentUrl,
				description: registryActs.description,
				quicksignProjectId: quicksignProjects.id,
				quicksignStatus: quicksignProjects.status,
				quicksignCompletedAt: quicksignProjects.completedAt,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				appointmentId: resolvedAppointmentId,
				appointmentStatus: appointments.status,
				enbSigningStatus: appointments.enbSigningStatus,
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.leftJoin(
				quicksignProjects,
				and(
					eq(quicksignProjects.documentFileObjectId, registryMeetingFileIdSql),
					eq(quicksignProjects.enpUserId, registryActs.enpUserId)
				)
			)
			.leftJoin(appointments, eq(appointments.id, resolvedAppointmentId))
			.where(eq(registryActs.id, id))
			.limit(1)
		if (!row) throw new NotFoundException("Notarized document not found")
		return this.mapNotarizedDocumentRowWithStorage(row)
	}

	private async mapNotarizedDocumentRowWithStorage(
		row: NotarizedDocumentRow
	): Promise<NotarizedDocument> {
		const mapped = mapNotarizedDocumentRow(row)
		if (!mapped.canViewDocument || !row.notarizedFileObjectId) return mapped
		const notarizedPdfReady = await this.canViewQuicksignNotarizedPdf(row.quicksignProjectId)
		return mapNotarizedDocumentRow(row, { storageReadable: notarizedPdfReady })
	}

	private async canViewQuicksignNotarizedPdf(projectId: string | null): Promise<boolean> {
		if (!projectId) return false
		try {
			return await this.notarizedArchive.probeQuicksignNotarizedPdfReady(projectId)
		} catch {
			return false
		}
	}

	async listAvRecordings(filter: ComplianceFilter): Promise<AvRecording[]> {
		const conditions = [
			eq(fileObjects.purpose, "session_recording" as const),
			isNull(fileObjects.deletedAt),
		]
		if (filter.enpUserId) conditions.push(eq(fileObjects.ownerUserId, filter.enpUserId))
		const { limit, offset } = pagination(filter)

		const rows = await db
			.select({
				id: fileObjects.id,
				appointmentId: appointmentDocuments.appointmentId,
				enpUserId: fileObjects.ownerUserId,
				enpName: sql<
					string | null
				>`coalesce(nullif(concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName}), ''), ${users.name})`,
				sha256: fileObjects.sha256,
				sizeBytes: fileObjects.sizeBytes,
				mime: fileObjects.mime,
				createdAt: fileObjects.createdAt,
			})
			.from(fileObjects)
			.leftJoin(appointmentDocuments, eq(appointmentDocuments.fileObjectId, fileObjects.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, fileObjects.ownerUserId))
			.leftJoin(users, eq(users.id, fileObjects.ownerUserId))
			.where(and(...conditions))
			.limit(limit)
			.offset(offset)

		return rows.map(row => ({
			id: row.id,
			sessionId: null,
			appointmentId: row.appointmentId,
			enpUserId: row.enpUserId,
			enpName: row.enpName,
			sha256: row.sha256,
			sizeBytes: row.sizeBytes,
			mime: row.mime,
			createdAt: row.createdAt.toISOString(),
		}))
	}

	private async assertAvRecordingFile(id: string): Promise<{ id: string; mime: string }> {
		const [row] = await db
			.select({ id: fileObjects.id, mime: fileObjects.mime })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, id),
					eq(fileObjects.purpose, "session_recording" as const),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!row) throw new NotFoundException("AV recording not found")
		return row
	}

	private avRecordingFilename(id: string, mime: string): string {
		if (mime.includes("webm")) return `av-recording-${id.slice(0, 8)}.webm`
		if (mime.includes("mp4")) return `av-recording-${id.slice(0, 8)}.mp4`
		return `av-recording-${id.slice(0, 8)}.bin`
	}

	async streamAvRecording(id: string, res: Response, opts?: { download?: boolean }): Promise<void> {
		const row = await this.assertAvRecordingFile(id)
		await this.files.pipeStoredFileToResponse(id, res, {
			download: opts?.download,
			filename: this.avRecordingFilename(row.id, row.mime),
		})
	}

	async getAvRecordingUrl(
		id: string,
		viewerUserId?: string
	): Promise<{ url: string; expiresAt: string }> {
		await this.assertAvRecordingFile(id)

		const expiresSeconds = 15 * 60
		const { url } = await this.files.getSignedDownloadUrlById(id, expiresSeconds, { viewerUserId })
		return { url, expiresAt: new Date(Date.now() + expiresSeconds * 1000).toISOString() }
	}
}
