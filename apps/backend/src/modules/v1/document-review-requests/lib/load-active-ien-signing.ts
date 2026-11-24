import { asc, eq, inArray } from "drizzle-orm"

import type { DocumentReviewRequest } from "@repo/contracts"
import {
	documentReviewRequestFiles,
	documentReviewRequests,
	quicksignProjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { dateToIsoOrNull } from "@/utils/safe-timestamp"

type ActiveIenSigning = NonNullable<DocumentReviewRequest["activeIenSigning"]>

interface IenSigningCandidate {
	appointmentId: string | null
	documentFileObjectId: string | null
	principalSigningInviteSentAt: Date | null
	status: string
	signingMode?: "live" | "pre_signed" | null
}

function toActiveIenSigning(project: IenSigningCandidate): ActiveIenSigning | null {
	if (project.status === "completed") return null
	const appointmentId = project.appointmentId?.trim()
	const documentFileId = project.documentFileObjectId?.trim()
	const linksSentAt = dateToIsoOrNull(project.principalSigningInviteSentAt ?? null)
	if (!appointmentId || !documentFileId || !linksSentAt) return null
	return { appointmentId, documentFileId, linksSentAt }
}

function isPreSignedProject(project: IenSigningCandidate): boolean {
	return project.signingMode === "pre_signed"
}

/**
 * Prefer the first pending live document with links sent. Pre-signed attestation invites also
 * claim principalSigningInviteSentAt, so a pending pre-signed doc must not block a later live
 * Sign IEN turn — but if no live doc is ready, keep pre-signed so NEXT STEP / QChat guidance
 * still surfaces the attestation link.
 */
function pickActiveIenSigning(
	projects: IenSigningCandidate[]
): ActiveIenSigning | null {
	let preSignedFallback: ActiveIenSigning | null = null
	for (const project of projects) {
		const active = toActiveIenSigning(project)
		if (!active) continue
		if (isPreSignedProject(project)) {
			preSignedFallback ??= active
			continue
		}
		return active
	}
	return preSignedFallback
}

/**
 * IEN QuickSign reviews: the active document's sign session once principal links were sent.
 * Multi-document reviews scan every linked project in document order. Live/UNSIGNED documents
 * win over pending pre-signed ones so mixed queues do not lock Sign IEN behind attestation.
 */
export async function loadActiveIenSigningByReviewId(
	rows: Pick<
		typeof documentReviewRequests.$inferSelect,
		"id" | "status" | "approvedPath" | "activeQuicksignProjectId"
	>[]
): Promise<Map<string, ActiveIenSigning>> {
	const result = new Map<string, ActiveIenSigning>()
	const reviewIds: string[] = []
	const fallbackProjectIdByReviewId = new Map<string, string>()
	for (const row of rows) {
		if (row.status !== "approved" || row.approvedPath !== "quicksign") continue
		reviewIds.push(row.id)
		const projectId = row.activeQuicksignProjectId?.trim()
		if (projectId) fallbackProjectIdByReviewId.set(row.id, projectId)
	}
	if (!reviewIds.length) return result

	const linkedProjects = await db
		.select({
			reviewRequestId: documentReviewRequestFiles.reviewRequestId,
			appointmentId: quicksignProjects.appointmentId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			principalSigningInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
			status: quicksignProjects.status,
			signingMode: quicksignProjects.signingMode,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			quicksignProjects,
			eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
		)
		.where(inArray(documentReviewRequestFiles.reviewRequestId, reviewIds))
		.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))

	const linkedByReview = new Map<string, IenSigningCandidate[]>()
	for (const project of linkedProjects) {
		const list = linkedByReview.get(project.reviewRequestId) ?? []
		list.push(project)
		linkedByReview.set(project.reviewRequestId, list)
	}
	for (const [reviewId, projects] of linkedByReview) {
		const active = pickActiveIenSigning(projects)
		if (active) result.set(reviewId, active)
	}

	// Reviews without file-linked projects keep the old single-project behavior.
	const fallbackLookups = [...fallbackProjectIdByReviewId].filter(
		([reviewId]) => !result.has(reviewId)
	)
	if (!fallbackLookups.length) return result

	const fallbackProjects = await db
		.select({
			id: quicksignProjects.id,
			appointmentId: quicksignProjects.appointmentId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			principalSigningInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
			status: quicksignProjects.status,
			signingMode: quicksignProjects.signingMode,
		})
		.from(quicksignProjects)
		.where(
			inArray(quicksignProjects.id, [...new Set(fallbackLookups.map(([, projectId]) => projectId))])
		)
	const fallbackById = new Map(fallbackProjects.map(p => [p.id, p]))

	for (const [reviewId, projectId] of fallbackLookups) {
		const project = fallbackById.get(projectId)
		if (!project) continue
		const active = pickActiveIenSigning([project])
		if (active) result.set(reviewId, active)
	}
	return result
}
