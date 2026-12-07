import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	findSharedDocumentType,
	isConsultationDurationMinutes,
	isRenSessionDurationMinutes,
	PhNotarialDocumentTypeEnum,
	type ConsultationDurationMinutes,
	type DocumentReviewRequest,
	type DocumentReviewRequestFile,
	type DocumentUploadLimitMb,
	type HybridParticipant,
	type RenSessionDurationMinutes,
} from "@repo/contracts"

import { isoToManilaDateTimeLocal } from "@/core/lib/manila-date-bounds"

import type { WizardAppointmentPurpose, WizardClientAppearanceMode, WizardSessionMode } from "./constants"
import {
	createInitialNotarizationDocumentDetails,
	NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE,
	type NotarizationDocumentDetails,
} from "./notarization-request-details"
import {
	createUploadDocumentDraft,
	uploadDraftFromSigningDetails,
	type UploadDocumentDraft,
	type UploaderIdentity,
} from "./upload-document-draft"

export interface SeededUploadedDocument {
	fileObjectId: string
	displayName: string
	sizeBytes: number
	mimeType: string
}

export interface CancelledUploadSeed {
	uploadedDocs: SeededUploadedDocument[]
	draftByFile: Record<string, UploadDocumentDraft>
	notarizationByFile: Record<string, NotarizationDocumentDetails>
	note: string
	companyRetainerName: string
	appointmentPurpose: WizardAppointmentPurpose
	sessionMode: WizardSessionMode | null
	clientAppearanceMode: WizardClientAppearanceMode
	hybridParticipants: HybridParticipant[]
	clientRecordingRequested: boolean
	legalSpecializations: string[]
	disclaimerAccepted: boolean
	scheduledSlotIso: string | null
	scheduledNotarizationAtLocal: string
	consultationDurationMinutes: ConsultationDurationMinutes | null
	sessionDurationMinutes: RenSessionDurationMinutes | null
	uploadLimitMb: DocumentUploadLimitMb
	/** Locked ENP when the cancelled upload was a direct booking. */
	directEnp: { id: string; displayName: string } | null
	/** Land on Document details when files + drafts were restored. */
	advanceToDetails: boolean
}

function futureProposedSlot(
	slots: readonly string[] | null | undefined,
	nowMs: number
): string | null {
	for (const slot of slots ?? []) {
		const trimmed = typeof slot === "string" ? slot.trim() : ""
		if (!trimmed) continue
		const ms = Date.parse(trimmed)
		if (Number.isFinite(ms) && ms > nowMs) return trimmed
	}
	return null
}

function notarizationDetailsFromFile(file: DocumentReviewRequestFile): NotarizationDocumentDetails {
	const base = createInitialNotarizationDocumentDetails()
	const purpose = file.purposeOfNotarization?.trim() ?? ""
	const notarizationType = file.notarizationType ?? base.notarizationType
	const documentType = file.documentType?.trim() ?? ""
	const documentTypeOther = file.documentTypeOther?.trim() ?? ""
	const ph = file.phDocumentType ?? null

	if (ph === "other" || (!ph && documentTypeOther)) {
		return {
			purposeOfNotarization: purpose,
			documentTypeSelection: NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE,
			customDocumentType: documentTypeOther || documentType,
			notarizationType,
		}
	}

	if (documentType && findSharedDocumentType(documentType)) {
		return {
			purposeOfNotarization: purpose,
			documentTypeSelection: findSharedDocumentType(documentType)!.name,
			customDocumentType: "",
			notarizationType,
		}
	}

	const legacy = ph ? PhNotarialDocumentTypeEnum.safeParse(ph) : null
	if (legacy?.success) {
		return {
			purposeOfNotarization: purpose,
			documentTypeSelection: legacy.data,
			customDocumentType: "",
			notarizationType,
		}
	}

	if (documentType) {
		return {
			purposeOfNotarization: purpose,
			documentTypeSelection: NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE,
			customDocumentType: documentType,
			notarizationType,
		}
	}

	return {
		...base,
		purposeOfNotarization: purpose,
		notarizationType,
	}
}

/**
 * Map a cancelled open-pool (or direct) review into Create Transaction form seed state.
 * Past proposed slots are dropped so schedule-past cancels do not immediately fail again.
 */
export function seedUploadFromCancelledReview(
	review: DocumentReviewRequest,
	uploader: UploaderIdentity,
	nowMs = Date.now()
): CancelledUploadSeed {
	const files = [...(review.files ?? [])]
		.filter(file => !file.removedAt)
		.sort((a, b) => a.sortOrder - b.sortOrder)

	const uploadedDocs: SeededUploadedDocument[] = files.map(file => ({
		fileObjectId: file.fileObjectId,
		displayName: file.displayName?.trim() || file.documentType?.trim() || "Document.pdf",
		sizeBytes: file.sizeBytes,
		mimeType: file.mimeType || "application/pdf",
	}))

	const draftByFile: Record<string, UploadDocumentDraft> = {}
	const notarizationByFile: Record<string, NotarizationDocumentDetails> = {}
	const requestMode =
		review.sessionMode === "remote" ||
		review.sessionMode === "in_person" ||
		review.sessionMode === "hybrid"
			? review.sessionMode
			: null

	for (const file of files) {
		draftByFile[file.fileObjectId] = uploadDraftFromSigningDetails(
			file.clientSigningDetails,
			uploader,
			file.clientSigningDetails?.notarizationMode ?? requestMode
		)
		notarizationByFile[file.fileObjectId] = notarizationDetailsFromFile(file)
	}

	if (uploadedDocs.length === 0) {
		// Keep empty maps; form stays on the upload step.
	}

	const appointmentPurpose: WizardAppointmentPurpose =
		review.appointmentPurpose === "consultation" ? "consultation" : "notarization"
	const scheduledSlotIso = futureProposedSlot(review.proposedSlots, nowMs)
	const duration = review.quoteDurationMinutes

	const directEnpId = review.directEnpUserId?.trim() || null
	const directEnp =
		directEnpId && review.enpId === directEnpId
			? {
					id: directEnpId,
					displayName: review.enpName?.trim() || "Your notary",
				}
			: directEnpId
				? {
						id: directEnpId,
						displayName: review.enpName?.trim() || "Your notary",
					}
				: null

	return {
		uploadedDocs,
		draftByFile:
			Object.keys(draftByFile).length > 0
				? draftByFile
				: uploadedDocs.reduce<Record<string, UploadDocumentDraft>>((acc, doc) => {
						acc[doc.fileObjectId] = createUploadDocumentDraft(uploader, requestMode)
						return acc
					}, {}),
		notarizationByFile,
		note: review.note?.trim() ?? "",
		companyRetainerName: review.companyRetainerName?.trim() ?? "",
		appointmentPurpose,
		sessionMode: requestMode,
		clientAppearanceMode:
			review.clientAppearanceMode === "remote" ? "remote" : "in_person",
		hybridParticipants: Array.isArray(review.hybridParticipants)
			? [...review.hybridParticipants]
			: [],
		clientRecordingRequested: Boolean(review.clientRecordingRequested),
		legalSpecializations: Array.isArray(review.legalSpecializations)
			? [...review.legalSpecializations]
			: [],
		disclaimerAccepted: Boolean(review.clientDisclaimerAcceptedAt),
		scheduledSlotIso,
		scheduledNotarizationAtLocal: scheduledSlotIso
			? (isoToManilaDateTimeLocal(scheduledSlotIso) ?? "")
			: "",
		consultationDurationMinutes:
			appointmentPurpose === "consultation" &&
			typeof duration === "number" &&
			isConsultationDurationMinutes(duration)
				? duration
				: null,
		sessionDurationMinutes:
			appointmentPurpose === "notarization" &&
			typeof duration === "number" &&
			isRenSessionDurationMinutes(duration)
				? duration
				: null,
		uploadLimitMb: (review.uploadLimitMb ?? DOCUMENT_UPLOAD_LIMIT_BASE_MB) as DocumentUploadLimitMb,
		directEnp,
		advanceToDetails: appointmentPurpose === "notarization" && uploadedDocs.length > 0,
	}
}
