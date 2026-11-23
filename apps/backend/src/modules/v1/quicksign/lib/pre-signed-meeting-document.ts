import { and, desc, eq } from "drizzle-orm"

import { appointmentDocuments, documentReviewRequests, quicksignProjects } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { defaultSigningProviderForNewProjects } from "@/common/signing/default-signing-provider"

import { resolveQuicksignSigningModeFromReview } from "./resolve-quicksign-signing-mode"
import { reviewFileSigningModeForAppointmentFile } from "./review-file-signing-mode"

/** True when this meeting file was marked Signed on the review. */
export async function isPreSignedMeetingDocument(
	appointmentId: string,
	documentFileId: string
): Promise<boolean> {
	const [fileProject] = await db
		.select({ signingMode: quicksignProjects.signingMode })
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.appointmentId, appointmentId),
				eq(quicksignProjects.documentFileObjectId, documentFileId)
			)
		)
		.orderBy(desc(quicksignProjects.updatedAt))
		.limit(1)
	if (fileProject?.signingMode === "live") return false
	if (fileProject?.signingMode === "pre_signed") {
		const [docLink] = await db
			.select({ notarizationType: appointmentDocuments.notarizationType })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, documentFileId)
				)
			)
			.limit(1)
		const notarizationType = docLink?.notarizationType?.trim()
		if (!notarizationType) return false
		return (
			resolveQuicksignSigningModeFromReview(
				"pre_signed",
				notarizationType as Parameters<typeof resolveQuicksignSigningModeFromReview>[1]
			) === "pre_signed"
		)
	}

	const perFile = await reviewFileSigningModeForAppointmentFile(appointmentId, documentFileId)
	if (perFile.mode === "live") return false
	if (perFile.mixed && perFile.mode !== "pre_signed") return false
	const [review] = await db
		.select({ signingMode: documentReviewRequests.signingMode })
		.from(documentReviewRequests)
		.where(eq(documentReviewRequests.approvedAppointmentId, appointmentId))
		.limit(1)
	const reviewMode = perFile.mode ?? review?.signingMode
	if (reviewMode !== "pre_signed") return false

	const [docLink] = await db
		.select({
			documentType: appointmentDocuments.documentType,
			notarizationType: appointmentDocuments.notarizationType,
		})
		.from(appointmentDocuments)
		.where(
			and(
				eq(appointmentDocuments.appointmentId, appointmentId),
				eq(appointmentDocuments.fileObjectId, documentFileId)
			)
		)
		.limit(1)
	const notarizationType = docLink?.notarizationType?.trim()
	if (!notarizationType) return false

	return (
		resolveQuicksignSigningModeFromReview(
			reviewMode,
			notarizationType as Parameters<typeof resolveQuicksignSigningModeFromReview>[1]
		) === "pre_signed"
	)
}

/**
 * Ensure a pre-signed QuickSign row exists without DocOnChain.
 * Used for ENB / attestation when the document was signed before the REN session.
 *
 * Legacy (DocOnChain): the row is completed at once and the original PDF is served.
 * QSign (`qsignEngineMode()` is in-process or remote): the row stays open until the ENP's QSign seal
 * stores the notarized package; it is never completed here.
 */
export async function ensurePreSignedMeetingQuicksignRow(
	enpUserId: string,
	appointmentId: string,
	documentFileId: string
): Promise<typeof quicksignProjects.$inferSelect | null> {
	if (!(await isPreSignedMeetingDocument(appointmentId, documentFileId))) return null

	const [existing] = await db
		.select()
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.enpUserId, enpUserId),
				eq(quicksignProjects.documentFileObjectId, documentFileId)
			)
		)
		.orderBy(desc(quicksignProjects.updatedAt))
		.limit(1)

	const now = new Date()

	if (existing) {
		if (
			existing.signingMode === "pre_signed" &&
			existing.status !== "completed" &&
			existing.signingProvider !== "qsign"
		) {
			const [updated] = await db
				.update(quicksignProjects)
				.set({
					status: "completed",
					signingMode: "pre_signed",
					completedAt: existing.completedAt ?? now,
					plotCompletedAt: existing.plotCompletedAt ?? now,
					updatedAt: now,
				})
				.where(eq(quicksignProjects.id, existing.id))
				.returning()
			return updated ?? existing
		}
		return existing
	}

	const [docLink] = await db
		.select({
			displayName: appointmentDocuments.displayName,
			documentType: appointmentDocuments.documentType,
			notarizationType: appointmentDocuments.notarizationType,
			feePhp: appointmentDocuments.feePhp,
		})
		.from(appointmentDocuments)
		.where(
			and(
				eq(appointmentDocuments.appointmentId, appointmentId),
				eq(appointmentDocuments.fileObjectId, documentFileId)
			)
		)
		.limit(1)
	if (!docLink) return null

	const documentName = docLink.documentType?.trim() || docLink.displayName?.trim() || "document.pdf"
	const docType = docLink.notarizationType ?? "acknowledgment"
	const feeSuffix =
		typeof docLink.feePhp === "number" && docLink.feePhp > 0 ? ` · fee:${docLink.feePhp}` : ""

	const qsign = defaultSigningProviderForNewProjects() === "qsign"
	const [inserted] = await db
		.insert(quicksignProjects)
		.values({
			enpUserId,
			documentFileObjectId: documentFileId,
			title: documentName,
			description: `Meeting · ${docType}${feeSuffix}`,
			// QSign: open for notary field placement and the seal; legacy: archive-only, done now.
			status: qsign ? "pending_signatures" : "completed",
			signingMode: "pre_signed",
			...(qsign ? { signingProvider: "qsign" as const } : {}),
			doconchainProjectUuid: null,
			plotCompletedAt: qsign ? null : now,
			completedAt: qsign ? null : now,
			appointmentId: null,
			expiresAt: new Date(now.getTime() + 14 * 86400000),
			createdAt: now,
			updatedAt: now,
		})
		.returning()

	return inserted ?? null
}
