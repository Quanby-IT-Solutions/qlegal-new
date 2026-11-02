import { z } from "zod"

import { AppointmentPurposeEnum } from "../appointments/appointments.schema.js"
import {
	PH_NOTARIAL_DOCUMENT_TYPES,
	PhNotarialDocumentTypeEnum,
	type PhNotarialDocumentType,
} from "../shared/ph-notarial-document-type.js"

/**
 * One client file on an unclaimed open-pool request.
 * File bytes, storage ids, and download URLs stay off this payload.
 */
export const AvailableDocumentSchema = z.object({
	reviewRequestId: z.string(),
	documentKey: z.string(),
	documentName: z.string(),
	/** FEAT-021 category. Null legacy types are stored as `other`. */
	category: PhNotarialDocumentTypeEnum,
	/** Client free-text name when the category is Other, including a legacy document name. */
	otherName: z.string().nullable(),
	uploadedAt: z.string(),
	/** Null when the restored exclusivity flow has no quote timer. */
	offersOpenUntil: z.string().nullable(),
	alreadyApprovedByViewer: z.boolean(),
	viewerBusyWithExclusiveUpload: z.boolean(),
	reclaimAvailableAt: z.string().nullable(),
	appointmentPurpose: AppointmentPurposeEnum,
	clientId: z.string(),
	clientName: z.string(),
})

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

/**
 * Metadata rows for the ENP Available Documents list.
 * Reuses whatever the open-pool list already returned: claimed requests, the viewer's own
 * uploads, and closed quote windows are left out.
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
		if (!availableDocumentQuoteWindowOpen(request.offersOpenUntil, nowMs)) continue

		const activeFiles = (request.files ?? []).filter(file => !file.removedAt)
		const sources = activeFiles.length > 0 ? activeFiles : [null]

		sources.forEach((file, index) => {
			const documentKey = file?.documentKey?.trim() || `${request.id}:${index}`
			rows.push({
				reviewRequestId: request.id,
				documentKey,
				documentName: documentNameFor(file, request.title),
				category: categoryFor(file),
				otherName: otherNameFor(file),
				uploadedAt: file?.createdAt?.trim() || request.createdAt,
				offersOpenUntil: request.offersOpenUntil ?? null,
				alreadyApprovedByViewer: Boolean(request.alreadyApprovedByViewer),
				viewerBusyWithExclusiveUpload: Boolean(request.viewerBusyWithExclusiveUpload),
				reclaimAvailableAt: request.reclaimAvailableAt ?? null,
				appointmentPurpose: request.appointmentPurpose ?? "notarization",
				clientId: request.clientId,
				clientName: request.clientName?.trim() || "Client",
			})
		})
	}

	return rows
}

export function countAvailableDocumentCategories(
	rows: readonly Pick<AvailableDocument, "category">[]
): Record<AvailableDocumentCategoryFilter, number> {
	const counts = { all: rows.length } as Record<AvailableDocumentCategoryFilter, number>
	for (const category of PH_NOTARIAL_DOCUMENT_TYPES) counts[category] = 0
	for (const row of rows) counts[row.category] += 1
	return counts
}

export function matchesAvailableDocumentCategory(
	row: Pick<AvailableDocument, "category">,
	filter: AvailableDocumentCategoryFilter
): boolean {
	if (filter === "all") return true
	return row.category === filter
}
