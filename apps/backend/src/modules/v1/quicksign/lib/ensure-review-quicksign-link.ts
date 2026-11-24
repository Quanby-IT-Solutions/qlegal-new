import { and, asc, eq, isNull, or, sql } from "drizzle-orm"

import type { SigningMode } from "@repo/contracts"
import {
	documentReviewRequestFiles,
	documentReviewRequests,
	quicksignProjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { resolveQuicksignSigningModeFromReview } from "./resolve-quicksign-signing-mode"

/** Resolve batch-level signing mode for a QuickSign project linked to document review. */
export async function resolveEffectiveQuicksignSigningMode(
	projectId: string
): Promise<SigningMode | null> {
	await ensureReviewFileQuicksignLink(projectId)

	const [project] = await db
		.select({ signingMode: quicksignProjects.signingMode })
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, projectId))
		.limit(1)
	if (!project) return null

	const [review] = await db
		.select({
			fileSigningMode: documentReviewRequestFiles.signingMode,
			fileNotarizationType: documentReviewRequestFiles.notarizationType,
			reviewSigningMode: documentReviewRequests.signingMode,
			notarizationType: documentReviewRequests.notarizationType,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(eq(documentReviewRequestFiles.quicksignProjectId, projectId))
		.limit(1)

	if (!review) return project.signingMode

	return resolveQuicksignSigningModeFromReview(
		review.fileSigningMode ?? review.reviewSigningMode,
		review.fileNotarizationType ?? review.notarizationType ?? "acknowledgment"
	)
}

/**
 * Copy the ENP's per-document Signed/Live choice onto the QuickSign project.
 * Skips projects that have already been plotted, so an in-progress envelope is not relabeled.
 */
export async function syncProjectSigningModeFromReviewFile(projectId: string): Promise<{
	signingMode: SigningMode
	corrected: boolean
} | null> {
	await ensureReviewFileQuicksignLink(projectId)

	const [file] = await db
		.select({
			signingMode: documentReviewRequestFiles.signingMode,
			notarizationType: documentReviewRequestFiles.notarizationType,
		})
		.from(documentReviewRequestFiles)
		.where(eq(documentReviewRequestFiles.quicksignProjectId, projectId))
		.limit(1)
	if (!file?.signingMode) return null

	const [project] = await db
		.select({
			signingMode: quicksignProjects.signingMode,
			plotCompletedAt: quicksignProjects.plotCompletedAt,
		})
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, projectId))
		.limit(1)
	if (!project) return null

	const signingMode = resolveQuicksignSigningModeFromReview(
		file.signingMode,
		file.notarizationType ?? "acknowledgment"
	)
	if (signingMode === project.signingMode || project.plotCompletedAt) {
		return { signingMode: project.signingMode, corrected: false }
	}

	await db
		.update(quicksignProjects)
		.set({ signingMode, updatedAt: new Date() })
		.where(eq(quicksignProjects.id, projectId))

	return { signingMode, corrected: true }
}

/** Backfill `document_review_request_files.quicksign_project_id` when bootstrap missed it. */
export async function ensureReviewFileQuicksignLink(projectId: string): Promise<void> {
	const [existing] = await db
		.select({ reviewRequestId: documentReviewRequestFiles.reviewRequestId })
		.from(documentReviewRequestFiles)
		.where(eq(documentReviewRequestFiles.quicksignProjectId, projectId))
		.limit(1)
	if (existing) return

	const [project] = await db
		.select({
			id: quicksignProjects.id,
			enpUserId: quicksignProjects.enpUserId,
			title: quicksignProjects.title,
			appointmentId: quicksignProjects.appointmentId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
		})
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, projectId))
		.limit(1)
	if (!project) return

	const reviewBase = and(
		eq(documentReviewRequests.enpUserId, project.enpUserId),
		eq(documentReviewRequests.status, "approved"),
		or(
			eq(documentReviewRequests.approvedPath, "quicksign"),
			eq(documentReviewRequests.approvedPath, "meeting")
		)
	)

	if (project.documentFileObjectId) {
		const [byFile] = await db
			.select({
				reviewRequestId: documentReviewRequestFiles.reviewRequestId,
				fileObjectId: documentReviewRequestFiles.fileObjectId,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(
				and(
					reviewBase,
					eq(documentReviewRequestFiles.fileObjectId, project.documentFileObjectId),
					isNull(documentReviewRequestFiles.quicksignProjectId)
				)
			)
			.limit(1)

		if (byFile) {
			await db
				.update(documentReviewRequestFiles)
				.set({ quicksignProjectId: projectId })
				.where(
					and(
						eq(documentReviewRequestFiles.reviewRequestId, byFile.reviewRequestId),
						eq(documentReviewRequestFiles.fileObjectId, byFile.fileObjectId)
					)
				)
			return
		}
	}

	const titleNorm = project.title.trim().toLowerCase()

	const unlinked = await db
		.select({
			reviewRequestId: documentReviewRequestFiles.reviewRequestId,
			fileObjectId: documentReviewRequestFiles.fileObjectId,
			displayName: documentReviewRequestFiles.displayName,
			sortOrder: documentReviewRequestFiles.sortOrder,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(
				reviewBase,
				isNull(documentReviewRequestFiles.quicksignProjectId),
				isNull(documentReviewRequestFiles.removedAt)
			)
		)
		.orderBy(asc(documentReviewRequestFiles.sortOrder))

	for (const file of unlinked) {
		if (project.documentFileObjectId && file.fileObjectId !== project.documentFileObjectId) {
			continue
		}

		const displayNorm = file.displayName?.trim().toLowerCase() ?? ""
		const titleMatches =
			(displayNorm && titleNorm === displayNorm) ||
			(displayNorm && titleNorm.includes(displayNorm)) ||
			(displayNorm && displayNorm.includes(titleNorm)) ||
			titleNorm.includes(`(${file.sortOrder + 1}/`)

		if (!titleMatches) continue

		await db
			.update(documentReviewRequestFiles)
			.set({ quicksignProjectId: projectId })
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, file.reviewRequestId),
					eq(documentReviewRequestFiles.fileObjectId, file.fileObjectId)
				)
			)
		return
	}

	if (project.appointmentId && project.documentFileObjectId) {
		const [peer] = await db
			.select({ reviewRequestId: documentReviewRequestFiles.reviewRequestId })
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(and(reviewBase, sql`${documentReviewRequestFiles.quicksignProjectId} IS NOT NULL`))
			.limit(1)

		if (peer) {
			const [orphan] = await db
				.select({
					fileObjectId: documentReviewRequestFiles.fileObjectId,
				})
				.from(documentReviewRequestFiles)
				.where(
					and(
						eq(documentReviewRequestFiles.reviewRequestId, peer.reviewRequestId),
						eq(documentReviewRequestFiles.fileObjectId, project.documentFileObjectId),
						isNull(documentReviewRequestFiles.quicksignProjectId)
					)
				)
				.limit(1)

			if (orphan) {
				await db
					.update(documentReviewRequestFiles)
					.set({ quicksignProjectId: projectId })
					.where(
						and(
							eq(documentReviewRequestFiles.reviewRequestId, peer.reviewRequestId),
							eq(documentReviewRequestFiles.fileObjectId, orphan.fileObjectId)
						)
					)
			}
		}
	}
}
