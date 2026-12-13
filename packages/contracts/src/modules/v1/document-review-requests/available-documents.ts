import { z } from "zod"

import { AppointmentPurposeEnum } from "../appointments/appointments.schema.js"
import {
	PH_NOTARIAL_DOCUMENT_TYPES,
	PhNotarialDocumentTypeEnum,
	type PhNotarialDocumentType,
} from "../shared/ph-notarial-document-type.js"
import {
	isOpenPoolClientSchedulePast,
	isOpenPoolUploadWithinRetention,
} from "./document-review-requests.schema.js"

/**
 * One client file inside an Available Documents upload row.
 * File bytes, storage ids, and download URLs stay off this payload.
 */
export const AvailableDocumentFileSchema = z.object({
	documentKey: z.string(),
	documentName: z.string(),
	/** FEAT-021 category. Null legacy types are stored as `other`. */
	category: PhNotarialDocumentTypeEnum,
	/** Client free-text name when the category is Other, including a legacy document name. */
	otherName: z.string().nullable(),
	uploadedAt: z.string(),
})

/**
 * One unclaimed open-pool upload (may contain multiple client files).
 * Approve/claim is per `reviewRequestId`, so the list keeps one row per upload.
 */
export const AvailableDocumentSchema = z.object({
	reviewRequestId: z.string(),
	documents: z.array(AvailableDocumentFileSchema).min(1),
	/**
	 * Absolute UTC deadline for this row. Open-pool uploads use the 24-hour
	 * retention window from upload time; null means no countdown (still age-filtered).
	 */
	offersOpenUntil: z.string().nullable(),
	alreadyApprovedByViewer: z.boolean(),
	viewerBusyWithExclusiveUpload: z.boolean(),
	reclaimAvailableAt: z.string().nullable(),
	appointmentPurpose: AppointmentPurposeEnum,
	clientId: z.string(),
	clientName: z.string(),
})

export type AvailableDocumentFile = z.infer<typeof AvailableDocumentFileSchema>
export type AvailableDocument = z.infer<typeof AvailableDocumentSchema>

export type AvailableDocumentCategoryFilter = "all" | PhNotarialDocumentType

export interface AvailableDocumentSourceFile {
	documentKey?: string | null
	displayName?: string | null
	documentType?: string | null
	phDocumentType?: PhNotarialDocumentType | null
	documentTypeOther?: string | null
	removedAt?: string | null
	createdAt?: string | null
}

export interface AvailableDocumentSourceRequest {
	id: string
	clientId: string
	clientName?: string | null
	enpId: string | null
	status: string
	title: string
	createdAt: string
	offersOpenUntil?: string | null
	alreadyApprovedByViewer?: boolean | null
	viewerBusyWithExclusiveUpload?: boolean | null
	reclaimAvailableAt?: string | null
	appointmentPurpose?: "notarization" | "consultation" | null
	proposedSlots?: readonly unknown[] | null
	sessionSignerSlots?: readonly unknown[] | null
	files?: readonly AvailableDocumentSourceFile[] | null
}

/** Open-pool rows are unclaimed client uploads. Assigned work stays in Appointments. */
export function isUnclaimedOpenPoolRequest(
	request: Pick<AvailableDocumentSourceRequest, "status" | "enpId">
): boolean {
	return request.status === "open" && !request.enpId?.trim()
}

/**
 * A null window is the current exclusivity flow (no timer). A past timestamp has closed.
 */
export function availableDocumentQuoteWindowOpen(
	offersOpenUntil: string | null | undefined,
	nowMs: number
): boolean {
	if (!offersOpenUntil) return true
	const until = Date.parse(offersOpenUntil)
	if (!Number.isFinite(until)) return true
	return until > nowMs
}

export function isEnpAvailableDocumentsRole(role: string | null | undefined): boolean {
	return role === "enp"
}

function categoryFor(file: AvailableDocumentSourceFile | null | undefined): PhNotarialDocumentType {
	if (file?.phDocumentType && file.phDocumentType !== "other") return file.phDocumentType
	return "other"
}

function otherNameFor(file: AvailableDocumentSourceFile | null | undefined): string | null {
	if (!file) return null
	if (file.phDocumentType && file.phDocumentType !== "other") return null
	const custom = file.documentTypeOther?.trim() || file.documentType?.trim() || ""
	return custom || null
}

function documentNameFor(
	file: AvailableDocumentSourceFile | null | undefined,
	title: string
): string {
	const display = file?.displayName?.trim()
	if (display) return display
	const fallback = title.trim()
	return fallback || "Document"
}

function toAvailableDocumentFile(
	file: AvailableDocumentSourceFile | null | undefined,
	request: AvailableDocumentSourceRequest,
	index: number
): AvailableDocumentFile {
	return {
		documentKey: file?.documentKey?.trim() || `${request.id}:${index}`,
		documentName: documentNameFor(file, request.title),
		category: categoryFor(file),
		otherName: otherNameFor(file),
		uploadedAt: file?.createdAt?.trim() || request.createdAt,
	}
}

/**
 * Earliest file upload time on the row, for the Uploaded column.
 */
export function availableDocumentUploadedAt(row: Pick<AvailableDocument, "documents">): string {
	let earliest = row.documents[0]?.uploadedAt ?? ""
	let earliestMs = Date.parse(earliest)
	for (let i = 1; i < row.documents.length; i++) {
		const uploadedAt = row.documents[i]?.uploadedAt ?? ""
		const ms = Date.parse(uploadedAt)
		if (!Number.isFinite(ms)) continue
		if (!Number.isFinite(earliestMs) || ms < earliestMs) {
			earliest = uploadedAt
			earliestMs = ms
		}
	}
	return earliest
}

/**
 * Unique FEAT-021 categories present on an upload, in document order.
 */
export function availableDocumentCategories(
	row: Pick<AvailableDocument, "documents">
): PhNotarialDocumentType[] {
	const seen = new Set<PhNotarialDocumentType>()
	const categories: PhNotarialDocumentType[] = []
	for (const document of row.documents) {
		if (seen.has(document.category)) continue
		seen.add(document.category)
		categories.push(document.category)
	}
	return categories
}

/**
 * Metadata rows for the ENP Available Documents list.
 * One row per open-pool upload (multi-file uploads stay grouped). Claimed requests,
 * the viewer's own uploads, closed quote windows, and uploads past the 24-hour
 * open-pool retention window are left out.
 */
export function toAvailableDocumentRows(
	requests: readonly AvailableDocumentSourceRequest[],
	viewerUserId: string,
	nowMs: number
): AvailableDocument[] {
	const rows: AvailableDocument[] = []

	for (const request of requests) {
		if (request.clientId === viewerUserId) continue
		if (!isUnclaimedOpenPoolRequest(request)) continue
		if (!isOpenPoolUploadWithinRetention(request.createdAt, nowMs)) continue
		// Only client `proposedSlots` count. Shaped review payloads fill empty
		// `sessionSignerSlots` with createdAt fallbacks for quote UX; treating those as
		// meeting times would hide every fresh open-pool upload from Available Documents
		// while the row is still open in the pool.
		if (
			isOpenPoolClientSchedulePast(
				{
					proposedSlots: request.proposedSlots,
					sessionSignerSlots: null,
				},
				nowMs
			)
		) {
			continue
		}
		if (!availableDocumentQuoteWindowOpen(request.offersOpenUntil, nowMs)) continue

		const activeFiles = (request.files ?? []).filter(file => !file.removedAt)
		const sources = activeFiles.length > 0 ? activeFiles : [null]
		const documents = sources.map((file, index) => toAvailableDocumentFile(file, request, index))

		rows.push({
			reviewRequestId: request.id,
			documents,
			offersOpenUntil: request.offersOpenUntil ?? null,
			alreadyApprovedByViewer: Boolean(request.alreadyApprovedByViewer),
			viewerBusyWithExclusiveUpload: Boolean(request.viewerBusyWithExclusiveUpload),
			reclaimAvailableAt: request.reclaimAvailableAt ?? null,
			appointmentPurpose: request.appointmentPurpose ?? "notarization",
			clientId: request.clientId,
			clientName: request.clientName?.trim() || "Client",
		})
	}

	return rows
}

export function countAvailableDocumentCategories(
	rows: readonly Pick<AvailableDocument, "documents">[]
): Record<AvailableDocumentCategoryFilter, number> {
	const counts = { all: rows.length } as Record<AvailableDocumentCategoryFilter, number>
	for (const category of PH_NOTARIAL_DOCUMENT_TYPES) counts[category] = 0
	for (const row of rows) {
		for (const category of availableDocumentCategories(row)) {
			counts[category] += 1
		}
	}
	return counts
}

export function matchesAvailableDocumentCategory(
	row: Pick<AvailableDocument, "documents">,
	filter: AvailableDocumentCategoryFilter
): boolean {
	if (filter === "all") return true
	return row.documents.some(document => document.category === filter)
}
