/** Act fields needed to match an upload's purpose of notarization. */
export type PurposeActRef = {
	id: string
	appointmentId: string | null
	documentFileObjectId: string | null
}

export type PurposeAppointmentParent = {
	id: string
	parentAppointmentId: string | null
}

export type PurposeReviewLink = {
	reviewRequestId: string
	approvedAppointmentId: string | null
	quoteAppointmentId: string | null
}

export type PurposeReviewFile = {
	reviewRequestId: string
	fileObjectId: string
	displayName: string | null
	purposeOfNotarization: string | null
	sha256: string | null
}

export type PurposeAppointmentDocument = {
	appointmentId: string
	fileObjectId: string
	displayName: string | null
}

export type PurposeFileHash = {
	id: string
	sha256: string | null
}

function trimmed(value: string | null | undefined): string {
	return value?.trim() ?? ""
}

function purposeOf(file: PurposeReviewFile | undefined): string | null {
	const purpose = trimmed(file?.purposeOfNotarization)
	return purpose || null
}

/** One shared purpose, or null when the candidates disagree or are blank. */
function solePurpose(files: PurposeReviewFile[]): string | null {
	const purposes = new Set(files.map(file => trimmed(file.purposeOfNotarization)).filter(Boolean))
	if (purposes.size !== 1) return null
	return [...purposes][0] ?? null
}

function linkAppointmentIds(
	act: PurposeActRef,
	parentByAppointmentId: Map<string, string | null>
): string[] {
	if (!act.appointmentId) return []
	const parentId = parentByAppointmentId.get(act.appointmentId) ?? null
	return parentId ? [act.appointmentId, parentId] : [act.appointmentId]
}

function documentCount(
	act: PurposeActRef,
	parentId: string | null,
	documents: PurposeAppointmentDocument[]
): number {
	if (!act.appointmentId) return 0
	const own = documents.filter(doc => doc.appointmentId === act.appointmentId)
	if (own.length > 0) return own.length
	if (!parentId) return 0
	return documents.filter(doc => doc.appointmentId === parentId).length
}

function resolveOne(
	act: PurposeActRef,
	input: {
		parentByAppointmentId: Map<string, string | null>
		reviews: PurposeReviewLink[]
		reviewFiles: PurposeReviewFile[]
		appointmentDocuments: PurposeAppointmentDocument[]
		hashByFileId: Map<string, string>
	}
): string | null {
	const appointmentIds = linkAppointmentIds(act, input.parentByAppointmentId)
	if (appointmentIds.length === 0) return null
	const appointmentIdSet = new Set(appointmentIds)
	const reviewIds = new Set(
		input.reviews
			.filter(
				review =>
					(review.approvedAppointmentId && appointmentIdSet.has(review.approvedAppointmentId)) ||
					(review.quoteAppointmentId && appointmentIdSet.has(review.quoteAppointmentId))
			)
			.map(review => review.reviewRequestId)
	)
	if (reviewIds.size === 0) return null
	const files = input.reviewFiles.filter(file => reviewIds.has(file.reviewRequestId))

	const byFileId = purposeOf(files.find(file => file.fileObjectId === act.documentFileObjectId))
	if (byFileId) return byFileId

	const meetingHash = act.documentFileObjectId
		? input.hashByFileId.get(act.documentFileObjectId)
		: undefined
	if (meetingHash) {
		const byHash = solePurpose(files.filter(file => file.sha256 === meetingHash))
		if (byHash) return byHash
	}

	const meetingDocument = input.appointmentDocuments.find(
		doc =>
			doc.fileObjectId === act.documentFileObjectId && appointmentIdSet.has(doc.appointmentId)
	)
	const meetingName = trimmed(meetingDocument?.displayName)
	if (meetingName) {
		const byName = solePurpose(files.filter(file => trimmed(file.displayName) === meetingName))
		if (byName) return byName
	}

	const parentId = act.appointmentId
		? (input.parentByAppointmentId.get(act.appointmentId) ?? null)
		: null
	if (documentCount(act, parentId, input.appointmentDocuments) !== 1) return null
	const withPurpose = files.filter(file => trimmed(file.purposeOfNotarization))
	return withPurpose.length === 1 ? trimmed(withPurpose[0]?.purposeOfNotarization) : null
}

/**
 * Match each registry act to the purpose the client entered for that document.
 * Meeting files are copies, so the act's file id often differs from the review file id.
 */
export function resolvePurposesOfNotarization(input: {
	acts: PurposeActRef[]
	appointments: PurposeAppointmentParent[]
	reviews: PurposeReviewLink[]
	reviewFiles: PurposeReviewFile[]
	appointmentDocuments: PurposeAppointmentDocument[]
	fileHashes: PurposeFileHash[]
}): Map<string, string | null> {
	const parentByAppointmentId = new Map(
		input.appointments.map(row => [row.id, row.parentAppointmentId])
	)
	const hashByFileId = new Map(
		input.fileHashes.flatMap(file => {
			const hash = trimmed(file.sha256)
			return hash ? [[file.id, hash] as const] : []
		})
	)
	const purposes = new Map<string, string | null>()
	for (const act of input.acts) {
		purposes.set(
			act.id,
			resolveOne(act, {
				parentByAppointmentId,
				reviews: input.reviews,
				reviewFiles: input.reviewFiles,
				appointmentDocuments: input.appointmentDocuments,
				hashByFileId,
			})
		)
	}
	return purposes
}
