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
	/** Client places of signing for this document, in party order. */
	signedLocations?: string[]
	/** Date and place each party entered for a pre-signed document. */
	signedFacts?: { signedAt: string | null; signedLocation: string | null }[]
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
		doc => doc.fileObjectId === act.documentFileObjectId && appointmentIdSet.has(doc.appointmentId)
	)
	const meetingName = trimmed(meetingDocument?.displayName)
	if (meetingName) {
		const byName = solePurpose(files.filter(file => trimmed(file.displayName) === meetingName))
		if (byName) return byName
	}

	// One review file is enough even when the appointment has several meeting docs
	// (hash/name can miss after a sealed copy replaces the meeting file id).
	if (files.length === 1) {
		const only = purposeOf(files[0])
		if (only) return only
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

function uniquePlaces(files: PurposeReviewFile[]): string[] {
	const places: string[] = []
	const seen = new Set<string>()
	for (const file of files) {
		for (const raw of file.signedLocations ?? []) {
			const place = trimmed(raw)
			if (!place || seen.has(place)) continue
			seen.add(place)
			places.push(place)
		}
	}
	return places
}

function fileHasSignedFacts(file: PurposeReviewFile): boolean {
	return (file.signedFacts ?? []).some(
		fact => Boolean(trimmed(fact.signedAt) || trimmed(fact.signedLocation))
	)
}

function matchedReviewFiles(
	act: PurposeActRef,
	input: {
		parentByAppointmentId: Map<string, string | null>
		reviews: PurposeReviewLink[]
		reviewFiles: PurposeReviewFile[]
		appointmentDocuments: PurposeAppointmentDocument[]
		hashByFileId: Map<string, string>
	}
): PurposeReviewFile[] {
	const appointmentIds = linkAppointmentIds(act, input.parentByAppointmentId)
	if (appointmentIds.length === 0) return []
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
	if (reviewIds.size === 0) return []
	const files = input.reviewFiles.filter(file => reviewIds.has(file.reviewRequestId))

	const byFileId = files.find(file => file.fileObjectId === act.documentFileObjectId)
	if (byFileId) return [byFileId]

	const meetingHash = act.documentFileObjectId
		? input.hashByFileId.get(act.documentFileObjectId)
		: undefined
	if (meetingHash) {
		const hashed = files.filter(file => file.sha256 === meetingHash)
		if (hashed.length === 1 || solePurpose(hashed)) return hashed
	}

	const meetingDocument = input.appointmentDocuments.find(
		doc => doc.fileObjectId === act.documentFileObjectId && appointmentIdSet.has(doc.appointmentId)
	)
	const meetingName = trimmed(meetingDocument?.displayName)
	if (meetingName) {
		const named = files.filter(file => trimmed(file.displayName) === meetingName)
		if (named.length === 1 || solePurpose(named)) return named
	}

	// Prefer a sole review file before requiring a single appointment document. Multi-doc
	// sessions often leave the act on a sealed/copy id whose hash no longer matches upload,
	// which used to drop invited pre-signed witness date/place from the ledger.
	if (files.length === 1) return files

	const withPlaces = files.filter(file => uniquePlaces([file]).length > 0)
	if (withPlaces.length === 1) return withPlaces
	const withFacts = files.filter(fileHasSignedFacts)
	if (withFacts.length === 1) return withFacts

	const parentId = act.appointmentId
		? (input.parentByAppointmentId.get(act.appointmentId) ?? null)
		: null
	if (documentCount(act, parentId, input.appointmentDocuments) !== 1) return []
	return []
}

/**
 * Client places of signing for the document behind each act.
 * Session location verification is applied separately and still wins at export.
 */
export function resolvePartySigningLocations(input: {
	acts: PurposeActRef[]
	appointments: PurposeAppointmentParent[]
	reviews: PurposeReviewLink[]
	reviewFiles: PurposeReviewFile[]
	appointmentDocuments: PurposeAppointmentDocument[]
	fileHashes: PurposeFileHash[]
}): Map<string, string[]> {
	const parentByAppointmentId = new Map(
		input.appointments.map(row => [row.id, row.parentAppointmentId])
	)
	const hashByFileId = new Map(
		input.fileHashes.flatMap(file => {
			const hash = trimmed(file.sha256)
			return hash ? [[file.id, hash] as const] : []
		})
	)
	const locations = new Map<string, string[]>()
	for (const act of input.acts) {
		locations.set(
			act.id,
			uniquePlaces(
				matchedReviewFiles(act, {
					parentByAppointmentId,
					reviews: input.reviews,
					reviewFiles: input.reviewFiles,
					appointmentDocuments: input.appointmentDocuments,
					hashByFileId,
				})
			)
		)
	}
	return locations
}

export type PreSignedFact = {
	signedAt: string | null
	signedLocation: string | null
}

function uniqueFacts(files: PurposeReviewFile[]): PreSignedFact[] {
	const facts: PreSignedFact[] = []
	const seen = new Set<string>()
	for (const file of files) {
		for (const raw of file.signedFacts ?? []) {
			const signedAt = trimmed(raw.signedAt) || null
			const signedLocation = trimmed(raw.signedLocation) || null
			if (!signedAt && !signedLocation) continue
			const key = `${signedAt ?? ""}|${(signedLocation ?? "").toLowerCase()}`
			if (seen.has(key)) continue
			seen.add(key)
			facts.push({ signedAt, signedLocation })
		}
	}
	return facts
}

/** Date and place of signing captured at upload for a pre-signed document. */
export function resolvePreSignedFacts(input: {
	acts: PurposeActRef[]
	appointments: PurposeAppointmentParent[]
	reviews: PurposeReviewLink[]
	reviewFiles: PurposeReviewFile[]
	appointmentDocuments: PurposeAppointmentDocument[]
	fileHashes: PurposeFileHash[]
}): Map<string, PreSignedFact[]> {
	const parentByAppointmentId = new Map(
		input.appointments.map(row => [row.id, row.parentAppointmentId])
	)
	const hashByFileId = new Map(
		input.fileHashes.flatMap(file => {
			const hash = trimmed(file.sha256)
			return hash ? [[file.id, hash] as const] : []
		})
	)
	const facts = new Map<string, PreSignedFact[]>()
	for (const act of input.acts) {
		facts.set(
			act.id,
			uniqueFacts(
				matchedReviewFiles(act, {
					parentByAppointmentId,
					reviews: input.reviews,
					reviewFiles: input.reviewFiles,
					appointmentDocuments: input.appointmentDocuments,
					hashByFileId,
				})
			)
		)
	}
	return facts
}
