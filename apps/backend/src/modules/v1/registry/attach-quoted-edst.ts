import { and, eq, inArray, isNull } from "drizzle-orm"

import type { RegistryAct } from "@repo/contracts"
import {
	appointmentDocuments,
	documentReviewRequestFiles,
	quicksignProjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { edstAmountForRegistryAct, type QuoteEdstSource } from "./quoted-edst"

function centavosToPhp(value: number | null): number | null {
	return typeof value === "number" ? value / 100 : null
}

/** Attach quote eDST onto book rows so a waived fee can still print the stamp amount. */
export async function attachQuotedEdstAmounts(acts: RegistryAct[]): Promise<RegistryAct[]> {
	const fileIds = [
		...new Set(
			acts
				.filter(act => act.feePhp === 0 && act.documentFileObjectId)
				.map(act => act.documentFileObjectId as string)
		),
	]
	if (fileIds.length === 0) {
		return acts.map(act => ({ ...act, edstAmountPhp: null }))
	}

	const [appointmentRows, reviewRows] = await Promise.all([
		db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				appointmentId: appointmentDocuments.appointmentId,
				feePhp: appointmentDocuments.feePhp,
				edstCount: appointmentDocuments.edstCount,
				edstAmountCentavos: appointmentDocuments.edstAmountCentavos,
			})
			.from(appointmentDocuments)
			.where(inArray(appointmentDocuments.fileObjectId, fileIds)),
		db
			.select({
				fileObjectId: documentReviewRequestFiles.fileObjectId,
				appointmentId: quicksignProjects.appointmentId,
				feePhp: documentReviewRequestFiles.feePhp,
				edstCount: documentReviewRequestFiles.edstCount,
				edstAmountCentavos: documentReviewRequestFiles.edstAmountCentavos,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(
				quicksignProjects,
				eq(documentReviewRequestFiles.quicksignProjectId, quicksignProjects.id)
			)
			.where(
				and(
					inArray(documentReviewRequestFiles.fileObjectId, fileIds),
					isNull(documentReviewRequestFiles.removedAt)
				)
			),
	])

	const appointmentDocs: QuoteEdstSource[] = appointmentRows.map(row => ({
		fileObjectId: row.fileObjectId,
		appointmentId: row.appointmentId,
		feePhp: row.feePhp,
		edstCount: row.edstCount,
		edstAmountPhp: centavosToPhp(row.edstAmountCentavos),
	}))
	const reviewDocs: QuoteEdstSource[] = reviewRows.map(row => ({
		fileObjectId: row.fileObjectId,
		appointmentId: row.appointmentId,
		feePhp: row.feePhp,
		edstCount: row.edstCount,
		edstAmountPhp: centavosToPhp(row.edstAmountCentavos),
	}))

	return acts.map(act => ({
		...act,
		edstAmountPhp: edstAmountForRegistryAct(act, appointmentDocs, reviewDocs),
	}))
}
