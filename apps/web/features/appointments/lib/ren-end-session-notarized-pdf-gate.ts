/**
 * REN End Session should stay disabled until each sealed notarized PDF can actually be
 * fetched/viewed (signing may complete before sealed bytes are ready).
 */

export type RenNotarizedPdfGateSigners = {
	completed?: boolean
	totalCount?: number
	signedCount?: number
	doconchainDeclined?: boolean
	doconchainProjectUuid?: string | null
	notarizedStoredInDb?: boolean
	notarizedPdfReady?: boolean
	signingMode?: "live" | "pre_signed" | null
	signingProvider?: string | null
}

export type RenNotarizedPdfGateDoc = {
	fileObjectId: string
	/** Attachment-level mode when signers payload is still loading. */
	signingMode?: "live" | "pre_signed" | null
	attachmentHasDoconchainProject: boolean
	/** Attachment has an in-app qsign project (no DocOnChain UUID). */
	attachmentHasQsignProject?: boolean
	signers?: RenNotarizedPdfGateSigners | null
	/** True once client prefetch successfully loaded PDF bytes. */
	prefetchReady?: boolean
	prefetchError?: string | null
}

export function isDocumentSigningCompleteForNotarizedPdf(
	signers: RenNotarizedPdfGateSigners | null | undefined
): boolean {
	if (!signers || signers.doconchainDeclined === true) return false
	if (signers.completed === true) return true
	return (
		signers.totalCount !== undefined &&
		signers.totalCount > 0 &&
		signers.signedCount === signers.totalCount
	)
}

export function documentIsPreSignedForNotarizedPdf(doc: RenNotarizedPdfGateDoc): boolean {
	return doc.signingMode === "pre_signed" || doc.signers?.signingMode === "pre_signed"
}

export function documentHasDoconchainProjectForNotarizedPdf(doc: RenNotarizedPdfGateDoc): boolean {
	return doc.attachmentHasDoconchainProject || Boolean(doc.signers?.doconchainProjectUuid?.trim())
}

function documentIsQsignForNotarizedPdf(doc: RenNotarizedPdfGateDoc): boolean {
	// Do not infer qsign from notarizedPdfReady — that flag can be true for DocOnChain
	// or (historically) from project status alone without sealed bytes.
	return (
		doc.attachmentHasQsignProject === true || doc.signers?.signingProvider === "qsign"
	)
}

/** True when the document has an initiated signing project (qsign or DocOnChain). */
export function documentHasSigningProjectForNotarizedPdf(doc: RenNotarizedPdfGateDoc): boolean {
	return documentHasDoconchainProjectForNotarizedPdf(doc) || documentIsQsignForNotarizedPdf(doc)
}

/** Signing finished and a sealed PDF is expected for this instrument. */
export function documentExpectsNotarizedPdf(doc: RenNotarizedPdfGateDoc): boolean {
	if (!isDocumentSigningCompleteForNotarizedPdf(doc.signers)) return false
	const isPreSigned = documentIsPreSignedForNotarizedPdf(doc)
	const hasProject = documentHasSigningProjectForNotarizedPdf(doc)
	return !isPreSigned || hasProject
}

/** Vault storage, or a qsign seal that reports ready. Pre-signed mode alone is not enough. */
export function notarizedPdfStoredOrQsignReady(input: {
	notarizedStoredInDb?: boolean | null
	notarizedPdfReady?: boolean | null
	signingProvider?: string | null
	attachmentHasQsignProject?: boolean | null
}): boolean {
	if (input.notarizedStoredInDb === true) return true
	const qsign = input.attachmentHasQsignProject === true || input.signingProvider === "qsign"
	return qsign && input.notarizedPdfReady === true
}

/** Backend reports sealed bytes are stored enough to start fetching. */
export function documentNotarizedPdfFetchable(doc: RenNotarizedPdfGateDoc): boolean {
	if (!documentExpectsNotarizedPdf(doc)) return false
	return notarizedPdfStoredOrQsignReady({
		notarizedStoredInDb: doc.signers?.notarizedStoredInDb,
		notarizedPdfReady: doc.signers?.notarizedPdfReady,
		signingProvider: doc.signers?.signingProvider,
		attachmentHasQsignProject: doc.attachmentHasQsignProject,
	})
}

/**
 * Still waiting on store and/or client fetch before View would work.
 * Prefetch hard-errors do not keep End Session blocked forever once sealed bytes
 * exist (or for pre-signed archive paths). Without stored bytes, keep waiting —
 * status-only "ready" must not unblock via a failed fetch.
 */
export function documentAwaitingNotarizedPdfView(doc: RenNotarizedPdfGateDoc): boolean {
	if (!documentExpectsNotarizedPdf(doc)) return false
	const sealedStored = doc.signers?.notarizedStoredInDb === true
	if (doc.prefetchError) {
		if (sealedStored || documentIsPreSignedForNotarizedPdf(doc)) return false
		return true
	}
	if (!documentNotarizedPdfFetchable(doc)) return true
	return doc.prefetchReady !== true
}

export function renEndSessionNotarizedPdfGate(docs: RenNotarizedPdfGateDoc[]): {
	blocked: boolean
	awaitingCount: number
} {
	let awaitingCount = 0
	for (const doc of docs) {
		if (documentAwaitingNotarizedPdfView(doc)) awaitingCount += 1
	}
	return { blocked: awaitingCount > 0, awaitingCount }
}

export const REN_END_SESSION_NOTARIZED_PDF_MESSAGE =
	"Please wait until each notarized document finishes processing and can be viewed in Documents before ending the session."
