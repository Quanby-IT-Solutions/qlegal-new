/**
 * Pair each review file with its meeting/shell appointment document.
 *
 * Meeting copies keep the review file's sha256. Relying on list position
 * (sortOrder vs createdAt) swaps pre_signed/live modes whenever those orders
 * diverge — identical createdAt timestamps make ORDER BY createdAt unstable.
 */

function normalizeName(value: string | null | undefined): string {
	return value?.trim().toLowerCase() ?? ""
}

export function pairReviewFilesWithAppointmentDocuments<
	R extends { fileObjectId: string; displayName?: string | null },
	D extends { fileObjectId: string; displayName?: string | null },
>(args: {
	reviewFiles: readonly R[]
	appointmentDocs: readonly D[]
	shaByFileId: ReadonlyMap<string, string | null | undefined>
}): Array<{ review: R; appointmentDoc: D | null }> {
	const remaining = [...args.appointmentDocs]
	const paired: Array<{ review: R; appointmentDoc: D | null }> = args.reviewFiles.map(review => {
		const reviewSha = args.shaByFileId.get(review.fileObjectId)?.trim() || null
		if (reviewSha) {
			const bySha = remaining.findIndex(doc => {
				const docSha = args.shaByFileId.get(doc.fileObjectId)?.trim() || null
				return Boolean(docSha && docSha === reviewSha)
			})
			if (bySha >= 0) {
				const [appointmentDoc] = remaining.splice(bySha, 1)
				return { review, appointmentDoc: appointmentDoc ?? null }
			}
		}

		const reviewName = normalizeName(review.displayName)
		if (reviewName) {
			const byName = remaining.findIndex(doc => normalizeName(doc.displayName) === reviewName)
			if (byName >= 0) {
				const [appointmentDoc] = remaining.splice(byName, 1)
				return { review, appointmentDoc: appointmentDoc ?? null }
			}
		}

		return { review, appointmentDoc: null }
	})

	for (const entry of paired) {
		if (entry.appointmentDoc || remaining.length === 0) continue
		const [appointmentDoc] = remaining.splice(0, 1)
		entry.appointmentDoc = appointmentDoc ?? null
	}

	return paired
}
