import type { DocumentReviewQuicksignQueue, QuicksignProject, SigningMode } from "@repo/contracts"

import { loadReviewQuicksignBootstrap } from "@/features/document-review/lib/review-quicksign-bootstrap"

import {
	createInitialQuickSignState,
	type FixtureFailure,
	type NotarizationType,
	type QuickSignState,
	type SignerPayload,
	type WitnessPayload,
	type WizardStep,
} from "./fixtures"
import type { NotarizationRequestDetails } from "./notarization-request-details"
import { formatQuicksignProjectLabel } from "./quicksign-error"

const STORAGE_KEY = "qlegal-quicksign-wizard-session:v2"

const WIZARD_STEP_VALUES: WizardStep[] = [
	"assign_signer",
	"select_types",
	"upload",
	"signing_details",
	"notarization_details",
	"plot_fields",
	"create_meeting",
]

const STEP_RANK: Record<WizardStep, number> = {
	assign_signer: 0,
	select_types: 1,
	upload: 2,
	signing_details: 3,
	notarization_details: 4,
	plot_fields: 5,
	create_meeting: 6,
}

function maxWizardStep(a: WizardStep, b: WizardStep): WizardStep {
	return STEP_RANK[a] >= STEP_RANK[b] ? a : b
}

const IEN_NON_WIZARD_STEPS: WizardStep[] = ["upload", "select_types"]

export type ResolveIenReviewWizardStepOptions = {
	/** Live IEN from document review — witnesses and signing on the plot panel. */
	liveIenFromReview?: boolean
	/** @deprecated Use liveIenFromReview */
	multiDocReview?: boolean
	persisted?: PersistedQuicksignSession | null
}

function isLiveIenFromReview(options?: ResolveIenReviewWizardStepOptions): boolean {
	return options?.liveIenFromReview === true || options?.multiDocReview === true
}

/** True when persisted wizard storage is an IEN document-review session (not standalone QuickSign). */
export function persistedSessionIsIenFromReview(
	persisted: PersistedQuicksignSession | null | undefined
): boolean {
	if (!persisted) return false
	return persisted.ienFromReview === true || Boolean(persisted.reviewQueue)
}

/**
 * Live/pre-signed IEN from review never uses Assign Signer / Select Types / Upload.
 * Stale sessionStorage can still hold those steps from the old wizard.
 */
export function coerceIenReviewUiStep(step: WizardStep, signingMode: SigningMode): WizardStep {
	if (signingMode === "pre_signed") return "plot_fields"
	if (
		step === "assign_signer" ||
		step === "select_types" ||
		step === "upload" ||
		step === "signing_details" ||
		step === "notarization_details"
	) {
		return "plot_fields"
	}
	return step
}

/** Authoritative step for IEN document-review flows — never upload/select_types. */
export function resolveIenReviewWizardStep(
	project: QuicksignProject,
	signingMode: SigningMode,
	options?: ResolveIenReviewWizardStepOptions
): WizardStep {
	if (signingMode === "pre_signed") {
		return "plot_fields"
	}

	if (isLiveIenFromReview(options)) {
		return "plot_fields"
	}

	if (project.appointmentId) return "create_meeting"
	if (!project.plotCompletedAt) return "assign_signer"
	return "create_meeting"
}

function coalesceIenReviewWizardStep(
	prevStep: WizardStep,
	nextStep: WizardStep,
	project: QuicksignProject,
	signingMode: SigningMode,
	ienFromReview: boolean,
	options?: ResolveIenReviewWizardStepOptions
): WizardStep {
	if (!ienFromReview) return maxWizardStep(nextStep, prevStep)

	const canonical = resolveIenReviewWizardStep(project, signingMode, options)
	if (IEN_NON_WIZARD_STEPS.includes(prevStep) || IEN_NON_WIZARD_STEPS.includes(nextStep)) {
		return canonical
	}
	if (prevStep === "assign_signer" || nextStep === "assign_signer") {
		return coerceIenReviewUiStep(canonical, signingMode)
	}
	if (signingMode === "pre_signed" && prevStep === "plot_fields") {
		return canonical
	}
	const coalesced = maxWizardStep(nextStep, prevStep)

	// Live IEN review: plot/send/sign per document on the plot panel — never create_meeting.
	if (
		isLiveIenFromReview(options) &&
		signingMode !== "pre_signed" &&
		coalesced === "create_meeting"
	) {
		return "plot_fields"
	}

	// Stale persisted create_meeting must not override the plot panel for live or pre-signed review.
	if (
		(isLiveIenFromReview(options) || signingMode === "pre_signed") &&
		prevStep === "create_meeting" &&
		canonical === "plot_fields"
	) {
		return "plot_fields"
	}

	return coalesced
}

function stepFromProject(project: QuicksignProject, ienFromReview: boolean): WizardStep {
	if (project.appointmentId) return "create_meeting"
	if (!project.doconchainProjectUuid?.trim()) {
		if (ienFromReview && project.signingMode === "pre_signed") {
			return "plot_fields"
		}
		return "upload"
	}
	if (project.signatories.length === 0 && project.signingMode !== "pre_signed") {
		return "assign_signer"
	}
	if (ienFromReview && project.signingMode !== "pre_signed" && !project.plotCompletedAt) {
		return "assign_signer"
	}
	if (ienFromReview && project.signingMode === "pre_signed" && !project.appointmentId) {
		if (!project.plotCompletedAt) {
			return project.doconchainProjectUuid?.trim() ? "plot_fields" : "assign_signer"
		}
		return "plot_fields"
	}
	return "create_meeting"
}

export type PersistedQuicksignSession = {
	projectId?: string | null
	documentFileId?: string | null
	signingMode?: QuickSignState["signingMode"]
	sessionMode?: QuickSignState["sessionMode"]
	step?: WizardStep
	upload?: Omit<QuickSignState["upload"], "file">
	documentSigningDetails?: QuickSignState["documentSigningDetails"]
	notarizationRequest?: NotarizationRequestDetails
	signer?: SignerPayload
	witnesses?: WitnessPayload[]
	documentTypeIds?: string[]
	fixtureFailure?: FixtureFailure
	meetingCreated?: boolean
	meeting?: QuickSignState["meeting"]
	clientJoinLink?: string
	enpJoinLink?: string
	signDocumentUrl?: string
	enpSignDocumentUrl?: string
	appointmentId?: string | null
	principalSignerStatus?: QuickSignState["principalSignerStatus"]
	signingComplete?: boolean
	registrySynced?: boolean
	reviewQueue?: DocumentReviewQuicksignQueue | null
	ienFromReview?: boolean
}

const NOTARIZATION_TYPES: NotarizationType[] = [
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"copy_certification",
	"signature_witnessing",
]

export function loadPersistedQuicksignSession(): PersistedQuicksignSession | null {
	if (typeof window === "undefined") return null
	try {
		const raw = sessionStorage.getItem(STORAGE_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as PersistedQuicksignSession & { step?: string }
		const step = WIZARD_STEP_VALUES.includes(parsed.step as WizardStep)
			? (parsed.step as WizardStep)
			: "assign_signer"
		return parsed
			? {
					...parsed,
					projectId:
						typeof parsed.projectId === "string" && parsed.projectId.trim()
							? parsed.projectId
							: null,
					step,
					documentTypeIds: Array.isArray(parsed.documentTypeIds)
						? parsed.documentTypeIds.filter(id => typeof id === "string" && id.trim())
						: [],
				}
			: null
	} catch {
		return null
	}
}

export function savePersistedQuicksignSession(state: QuickSignState): void {
	if (typeof window === "undefined") return
	const payload: PersistedQuicksignSession = {
		projectId: state.projectId,
		documentFileId: state.documentFileId,
		signingMode: state.signingMode,
		sessionMode: state.sessionMode,
		step: state.step,
		upload: {
			fileName: state.upload.fileName,
			notarizationType: state.upload.notarizationType,
		},
		documentSigningDetails: state.documentSigningDetails,
		notarizationRequest: state.notarizationRequest,
		signer: state.signer,
		witnesses: state.witnesses,
		documentTypeIds: state.documentTypeIds,
		fixtureFailure: state.fixtureFailure,
		meetingCreated: state.meetingCreated,
		meeting: state.meeting,
		clientJoinLink: state.clientJoinLink,
		enpJoinLink: state.enpJoinLink,
		signDocumentUrl: state.signDocumentUrl,
		enpSignDocumentUrl: state.enpSignDocumentUrl,
		appointmentId: state.appointmentId,
		principalSignerStatus: state.principalSignerStatus,
		signingComplete: state.signingComplete,
		registrySynced: state.registrySynced,
		reviewQueue: state.reviewQueue,
		ienFromReview: state.ienFromReview,
	}
	try {
		sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
	} catch {
		/* quota / private mode */
	}
}

export function clearPersistedQuicksignSession(): void {
	if (typeof window === "undefined") return
	try {
		sessionStorage.removeItem(STORAGE_KEY)
	} catch {
		/* ignore */
	}
}

/** Pin a QuickSign project before navigating to `/ien-session` so resume picks the right session. */
export function primeQuicksignProjectResume(
	projectId: string,
	options?: { ienFromReview?: boolean }
): void {
	if (typeof window === "undefined" || !projectId.trim()) return
	const existing = loadPersistedQuicksignSession()
	try {
		sessionStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				...existing,
				projectId,
				...(options?.ienFromReview === true
					? { ienFromReview: true, sessionMode: "in_person" as const }
					: {}),
			} satisfies PersistedQuicksignSession)
		)
	} catch {
		/* quota / private mode */
	}
}

/** True when session storage already indicates an IEN (document-review / in-person) flow. */
export function isIenQuicksignSessionPending(): boolean {
	if (typeof window === "undefined") return false
	if (loadReviewQuicksignBootstrap()) return true
	const persisted = loadPersistedQuicksignSession()
	return persistedSessionIsIenFromReview(persisted)
}

export function quicksignWizardStepLabel(step: WizardStep): string {
	switch (step) {
		case "assign_signer":
			return "Add witnesses"
		case "select_types":
			return "Select document types"
		case "upload":
			return "Upload document"
		case "plot_fields":
			return "Plot signatures"
		case "create_meeting":
			return "Signing in progress"
		default:
			return "In progress"
	}
}

export function isQuicksignSessionComplete(project: QuicksignProject): boolean {
	if (project.status === "completed") {
		return true
	}
	if (project.signingComplete === true) {
		return true
	}
	if (project.completedAt) {
		return true
	}
	return false
}

export function isResumableQuicksignProject(project: QuicksignProject): boolean {
	if (project.status === "expired" || project.status === "cancelled") {
		return false
	}
	return !isQuicksignSessionComplete(project)
}

export function deriveWizardStepFromProject(
	project: QuicksignProject,
	persisted?: PersistedQuicksignSession | null
): WizardStep {
	if (project.appointmentId) return "create_meeting"

	const ienFromReview = Boolean(
		persisted?.projectId === project.id && persistedSessionIsIenFromReview(persisted)
	)
	let step = stepFromProject(project, ienFromReview)
	if (persisted?.projectId !== project.id) return step

	if (persisted.step) {
		step = maxWizardStep(step, persisted.step)
	}
	return step
}

function parseNotarizationType(description: string | null): NotarizationType {
	if (!description) return "acknowledgment"
	const match = description.match(/QuickSign\s*·\s*(\w+)/i)
	const raw = match?.[1]?.toLowerCase().replace(/\s+/g, "_") ?? ""
	if (NOTARIZATION_TYPES.includes(raw as NotarizationType)) {
		return raw as NotarizationType
	}
	return "acknowledgment"
}

function signerPayloadFromSignatory(
	signatory: QuicksignProject["signatories"][number]
): SignerPayload {
	const parts = signatory.name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) {
		return { email: signatory.email, firstName: "", lastName: "" }
	}
	if (parts.length === 1) {
		return { email: signatory.email, firstName: parts[0]!, lastName: "" }
	}
	return {
		email: signatory.email,
		firstName: parts[0]!,
		lastName: parts.slice(1).join(" "),
	}
}

export function buildQuickSignStateFromProject(
	project: QuicksignProject,
	persisted: PersistedQuicksignSession | null,
	fixtureFailure: FixtureFailure,
	options?: { ienFromReview?: boolean; reviewQueue?: DocumentReviewQuicksignQueue | null }
): QuickSignState {
	const initial = createInitialQuickSignState()
	const principalSignatory =
		project.signatories.find(s => s.role === "principal") ?? project.signatories[0]
	const signerFromDb = principalSignatory
		? signerPayloadFromSignatory(principalSignatory)
		: initial.signer
	const witnessesFromDb = project.signatories
		.filter(s => s.role === "witness")
		.map(signerPayloadFromSignatory)
	const usePersistedSigner =
		persisted?.projectId === project.id &&
		persisted.signer &&
		(persisted.signer.email.trim() || persisted.signer.firstName.trim())

	const samePersisted = persisted?.projectId === project.id
	const projectDocumentTypeIds = (project.documentTypes ?? []).map(t => t.id)
	const meetingCreated =
		Boolean(project.appointmentId) || (samePersisted && Boolean(persisted?.meetingCreated))

	const reviewQueue =
		options?.reviewQueue ?? (samePersisted ? (persisted?.reviewQueue ?? null) : null)

	const ienFromReview =
		options?.ienFromReview === true ||
		Boolean(reviewQueue) ||
		(samePersisted && persistedSessionIsIenFromReview(persisted))

	const signingMode = project.signingMode
	const isPreSignedReview = ienFromReview && signingMode === "pre_signed"
	const liveIenFromReview = ienFromReview && signingMode === "live"

	const step = ienFromReview
		? resolveIenReviewWizardStep(project, signingMode, { liveIenFromReview, persisted })
		: deriveWizardStepFromProject(project, persisted)

	return {
		...initial,
		fixtureFailure: persisted?.fixtureFailure ?? fixtureFailure,
		step,
		projectId: project.id,
		projectRef: formatQuicksignProjectLabel(project.id),
		documentFileId:
			project.appointmentId || !samePersisted
				? project.documentFileId
				: persisted?.documentFileId
					? persisted.documentFileId
					: project.documentFileId,
		signingMode: project.signingMode,
		sessionMode: ienFromReview
			? "in_person"
			: samePersisted && persisted?.sessionMode
				? persisted.sessionMode
				: initial.sessionMode,
		upload: {
			file: null,
			fileName:
				samePersisted && persisted?.upload?.fileName ? persisted.upload.fileName : project.title,
			notarizationType:
				samePersisted && persisted?.upload?.notarizationType
					? persisted.upload.notarizationType
					: parseNotarizationType(project.description),
		},
		signer: usePersistedSigner ? { ...signerFromDb, ...persisted!.signer } : signerFromDb,
		witnesses:
			samePersisted && persisted?.witnesses?.length ? persisted.witnesses : witnessesFromDb,
		signerAdded: isPreSignedReview || Boolean(principalSignatory),
		documentTypeIds:
			samePersisted && persisted?.documentTypeIds?.length
				? persisted.documentTypeIds
				: projectDocumentTypeIds,
		meetingCreated,
		meeting: samePersisted && persisted.meeting ? persisted.meeting : initial.meeting,
		clientJoinLink: samePersisted ? (persisted.clientJoinLink ?? "") : "",
		enpJoinLink: samePersisted ? (persisted.enpJoinLink ?? "") : "",
		signDocumentUrl: samePersisted ? (persisted.signDocumentUrl ?? "") : "",
		enpSignDocumentUrl: samePersisted ? (persisted.enpSignDocumentUrl ?? "") : "",
		principalSignerStatus:
			samePersisted && persisted.principalSignerStatus ? persisted.principalSignerStatus : null,
		appointmentId:
			project.appointmentId ?? (samePersisted ? (persisted.appointmentId ?? null) : null),
		signingComplete:
			project.signingComplete === true ||
			(samePersisted ? (persisted.signingComplete ?? false) : false),
		registrySynced:
			project.registrySynced === true ||
			(samePersisted ? (persisted.registrySynced ?? false) : false),
		reviewQueue,
		ienFromReview,
	}
}

/** Reconcile live wizard state with authoritative project row (GET /quicksign/:id). */
export function mergeQuickSignStateFromProject(
	prev: QuickSignState,
	project: QuicksignProject,
	persisted: PersistedQuicksignSession | null
): QuickSignState {
	const reviewQueue = prev.reviewQueue ?? persisted?.reviewQueue ?? null
	const next = buildQuickSignStateFromProject(project, persisted, prev.fixtureFailure, {
		ienFromReview: prev.ienFromReview || Boolean(reviewQueue),
		reviewQueue,
	})
	if (prev.projectId !== project.id) return next

	const liveIenFromReview =
		(prev.ienFromReview || next.ienFromReview) && (prev.signingMode || next.signingMode) === "live"
	const stepOptions: ResolveIenReviewWizardStepOptions = { liveIenFromReview, persisted }

	return {
		...next,
		step: coalesceIenReviewWizardStep(
			prev.step,
			next.step,
			project,
			prev.signingMode || next.signingMode,
			prev.ienFromReview || next.ienFromReview,
			stepOptions
		),
		isLoading: prev.isLoading,
		error: prev.error,
		errorCode: prev.errorCode,
		meetingCreated: next.meetingCreated || prev.meetingCreated,
		meeting: prev.meeting.date.trim() || prev.meeting.time.trim() ? prev.meeting : next.meeting,
		clientJoinLink: prev.clientJoinLink || next.clientJoinLink,
		enpJoinLink: prev.enpJoinLink || next.enpJoinLink,
		signDocumentUrl: prev.signDocumentUrl || next.signDocumentUrl,
		enpSignDocumentUrl: prev.enpSignDocumentUrl || next.enpSignDocumentUrl,
		principalSignerStatus: prev.principalSignerStatus ?? next.principalSignerStatus,
		appointmentId: next.appointmentId ?? prev.appointmentId,
		documentFileId: next.documentFileId ?? prev.documentFileId,
		signingComplete: next.signingComplete || prev.signingComplete,
		registrySynced: next.registrySynced || prev.registrySynced,
		reviewQueue: prev.reviewQueue ?? next.reviewQueue,
		ienFromReview: prev.ienFromReview || next.ienFromReview,
		sessionMode: prev.sessionMode,
		signer:
			prev.signer.email.trim() || prev.signer.firstName.trim() || prev.signer.lastName.trim()
				? prev.signer
				: next.signer,
		witnesses:
			prev.projectId !== project.id
				? next.witnesses
				: prev.witnesses.length
					? prev.witnesses
					: next.witnesses,
		documentTypeIds: prev.documentTypeIds.length ? prev.documentTypeIds : next.documentTypeIds,
	}
}

export function pickResumableProject(
	projects: QuicksignProject[],
	persisted: PersistedQuicksignSession | null
): QuicksignProject | null {
	const resumable = projects.filter(isResumableQuicksignProject)
	if (!resumable.length) return null

	if (persisted?.projectId) {
		const match = resumable.find(p => p.id === persisted.projectId)
		if (match) return match
		// Do not resume an unrelated draft when the stored session is IEN-from-review.
		if (persistedSessionIsIenFromReview(persisted)) return null
	}

	return resumable[0] ?? null
}
