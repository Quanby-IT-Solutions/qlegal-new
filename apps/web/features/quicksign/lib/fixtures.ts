"use client"

import type { DocumentReviewQuicksignQueue, QuicksignErrorCode, SigningMode } from "@repo/contracts"

export type NotarizationType =
	| "acknowledgment"
	| "jurat"
	| "oath_affirmation"
	| "copy_certification"
	| "signature_witnessing"
	| "inspection_request"
	| "reproduction_request"

export const NOTARIZATION_TYPE_OPTIONS: { value: NotarizationType; label: string }[] = [
	{ value: "acknowledgment", label: "Acknowledgment" },
	{ value: "jurat", label: "Jurat" },
	{ value: "oath_affirmation", label: "Oath / Affirmation" },
	{ value: "signature_witnessing", label: "Signature Witnessing" },
	{ value: "copy_certification", label: "Certified True Copy" },
	{ value: "inspection_request", label: "Inspection Request" },
	{ value: "reproduction_request", label: "Reproduction Request" },
]

/**
 * RON-143: types offered when creating a new QuickSign meeting. Certified True Copy, inspection
 * and reproduction start from Notarized; the full list above still labels existing records.
 */
export const NEW_MEETING_NOTARIZATION_TYPE_OPTIONS = NOTARIZATION_TYPE_OPTIONS.filter(
	option =>
		option.value !== "copy_certification" &&
		option.value !== "inspection_request" &&
		option.value !== "reproduction_request"
)

/** The create-meeting options, keeping an existing record's own type selectable. */
export function newMeetingNotarizationTypeOptions(current: NotarizationType | null | undefined) {
	const options = NEW_MEETING_NOTARIZATION_TYPE_OPTIONS
	if (!current || options.some(option => option.value === current)) return options
	const legacy = NOTARIZATION_TYPE_OPTIONS.find(option => option.value === current)
	return legacy ? [...options, legacy] : options
}

export function supportsPreSignedNotarization(type: NotarizationType): boolean {
	return type === "acknowledgment" || type === "oath_affirmation"
}

export type QuickSignSessionMode = "remote" | "in_person" | "hybrid"

export const SESSION_MODE_OPTIONS: { value: QuickSignSessionMode; label: string }[] = [
	{ value: "remote", label: "Remote (Online)" },
	{ value: "in_person", label: "In-Person" },
	{ value: "hybrid", label: "Hybrid" },
]

export type WizardStep =
	| "assign_signer"
	| "select_types"
	| "upload"
	| "plot_fields"
	| "create_meeting"

export const WIZARD_STEPS: { key: WizardStep; label: string; number: number }[] = [
	{ key: "assign_signer", label: "Assign Signer", number: 1 },
	{ key: "select_types", label: "Select Types", number: 2 },
	{ key: "upload", label: "Upload Document", number: 3 },
	{ key: "create_meeting", label: "Create Meeting", number: 4 },
]

/** Live IEN from document review — plot panel handles witnesses per document (1 or more files). */
export const IEN_REVIEW_LIVE_WIZARD_STEPS: { key: WizardStep; label: string; number: number }[] = [
	{ key: "plot_fields", label: "Plot signatures", number: 1 },
	{ key: "create_meeting", label: "Send for signing", number: 2 },
]

/** @deprecated Use IEN_REVIEW_LIVE_WIZARD_STEPS — kept for imports/tests. */
export const IEN_REVIEW_MULTI_DOC_LIVE_WIZARD_STEPS = IEN_REVIEW_LIVE_WIZARD_STEPS

/** @deprecated Live IEN review no longer uses a separate assign_signer step. */
export const IEN_REVIEW_WIZARD_STEPS: { key: WizardStep; label: string; number: number }[] = [
	{ key: "assign_signer", label: "Add witnesses", number: 1 },
	{ key: "plot_fields", label: "Plot signatures", number: 2 },
	{ key: "create_meeting", label: "Send for signing", number: 3 },
]

/** IEN pre-signed: principal signed on upload; ENP plots and signs in DocOnChain. */
export const IEN_REVIEW_PRE_SIGNED_WIZARD_STEPS: {
	key: WizardStep
	label: string
	number: number
}[] = [{ key: "plot_fields", label: "Notarize (pre-signed)", number: 1 }]

export function wizardStepsForFlow(ienFromReview: boolean, signingMode: SigningMode = "live") {
	if (!ienFromReview) return WIZARD_STEPS
	if (signingMode === "pre_signed") return IEN_REVIEW_PRE_SIGNED_WIZARD_STEPS
	return IEN_REVIEW_LIVE_WIZARD_STEPS
}

export interface UploadPayload {
	file: File | null
	fileName: string
	notarizationType: NotarizationType
}

export interface SignerPayload {
	email: string
	firstName: string
	lastName: string
}

export type WitnessPayload = SignerPayload

export interface MeetingPayload {
	date: string
	time: string
	notes: string
}

export type FixtureFailure = "none" | "project_creation" | "add_signer" | "project_expired"

export const FIXTURE_FAILURE_OPTIONS: { value: FixtureFailure; label: string }[] = [
	{ value: "none", label: "No failure" },
	{ value: "project_creation", label: "Project creation fails" },
	{ value: "add_signer", label: "Add signer fails" },
	{ value: "project_expired", label: "Project expired" },
]

export interface QuickSignState {
	step: WizardStep
	upload: UploadPayload
	/** QuickSign project id from API (set after create / retry). */
	projectId: string | null
	/** Human-readable label derived from project id. */
	projectRef: string | null
	/** Stored `qs_original` file id after upload (for retry without re-upload). */
	documentFileId: string | null
	signingMode: SigningMode
	sessionMode: QuickSignSessionMode
	signer: SignerPayload
	witnesses: WitnessPayload[]
	signerAdded: boolean
	documentTypeIds: string[]
	meetingCreated: boolean
	meeting: MeetingPayload
	clientJoinLink: string
	enpJoinLink: string
	/** Principal/client DocOnChain URL (invite email). */
	signDocumentUrl: string
	enpSignDocumentUrl: string
	principalSignerStatus: {
		email: string
		name: string
		hasSigned: boolean
		signedAt: string | null
	} | null
	appointmentId: string | null
	signingComplete: boolean
	registrySynced: boolean
	fixtureFailure: FixtureFailure
	/** Machine-readable code from last API error (Flow 8 recovery). */
	errorCode: QuicksignErrorCode | null
	isLoading: boolean
	error: string | null
	/** Set when continuing an IEN document-review approval queue */
	reviewQueue: DocumentReviewQuicksignQueue | null
	ienFromReview: boolean
}

export function createInitialQuickSignState(): QuickSignState {
	return {
		step: "assign_signer",
		upload: {
			file: null,
			fileName: "",
			notarizationType: "acknowledgment",
		},
		projectId: null,
		projectRef: null,
		documentFileId: null,
		signingMode: "live",
		sessionMode: "in_person",
		signer: { email: "", firstName: "", lastName: "" },
		witnesses: [],
		signerAdded: false,
		documentTypeIds: [],
		meetingCreated: false,
		meeting: { date: "", time: "", notes: "" },
		clientJoinLink: "",
		enpJoinLink: "",
		signDocumentUrl: "",
		enpSignDocumentUrl: "",
		principalSignerStatus: null,
		appointmentId: null,
		signingComplete: false,
		registrySynced: false,
		fixtureFailure: "none",
		errorCode: null,
		isLoading: false,
		error: null,
		reviewQueue: null,
		ienFromReview: false,
	}
}
