import type { QuicksignProject } from "@repo/contracts"

import { formatQuicksignProjectLabel } from "./quicksign-error"
import {
	createInitialQuickSignState,
	type FixtureFailure,
	type NotarizationType,
	type PlotFieldsState,
	type QuickSignState,
	type SignerPayload,
	type WizardStep,
} from "./fixtures"

const STORAGE_KEY = "qlegal-quicksign-wizard-session"

export type PersistedQuicksignSession = {
	projectId: string
	plotFields?: PlotFieldsState
	signer?: SignerPayload
	fixtureFailure?: FixtureFailure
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
		const parsed = JSON.parse(raw) as PersistedQuicksignSession
		if (typeof parsed.projectId !== "string" || !parsed.projectId.trim()) return null
		return parsed
	} catch {
		return null
	}
}

export function savePersistedQuicksignSession(state: QuickSignState): void {
	if (typeof window === "undefined" || !state.projectId) return
	const payload: PersistedQuicksignSession = {
		projectId: state.projectId,
		plotFields: state.plotFields,
		signer: state.signer,
		fixtureFailure: state.fixtureFailure,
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

export function isResumableQuicksignProject(project: QuicksignProject): boolean {
	if (project.appointmentId) return false
	if (project.status === "completed" || project.status === "expired" || project.status === "cancelled") {
		return false
	}
	return true
}

export function deriveWizardStepFromProject(project: QuicksignProject): WizardStep {
	if (!project.doconchainProjectUuid?.trim()) return "upload"
	if (project.signatories.length === 0) return "add_signer"
	if (!project.plotCompletedAt) return "plot_fields"
	return "create_meeting"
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

function signerPayloadFromSignatory(signatory: QuicksignProject["signatories"][number]): SignerPayload {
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
	fixtureFailure: FixtureFailure
): QuickSignState {
	const initial = createInitialQuickSignState()
	const firstSignatory = project.signatories[0]
	const signerFromDb = firstSignatory ? signerPayloadFromSignatory(firstSignatory) : initial.signer
	const usePersistedSigner =
		persisted?.projectId === project.id &&
		persisted.signer &&
		(persisted.signer.email.trim() || persisted.signer.firstName.trim())

	return {
		...initial,
		fixtureFailure: persisted?.fixtureFailure ?? fixtureFailure,
		step: deriveWizardStepFromProject(project),
		projectId: project.id,
		projectRef: formatQuicksignProjectLabel(project.id),
		documentFileId: project.documentFileId,
		upload: {
			file: null,
			fileName: project.title,
			notarizationType: parseNotarizationType(project.description),
		},
		signer: usePersistedSigner ? { ...signerFromDb, ...persisted!.signer } : signerFromDb,
		signerAdded: project.signatories.length > 0,
		plotFields:
			persisted?.projectId === project.id && persisted.plotFields
				? {
						plotterOpened: persisted.plotFields.plotterOpened ?? false,
						confirmed: persisted.plotFields.confirmed ?? false,
						enpAlreadyPlotted: persisted.plotFields.enpAlreadyPlotted ?? false,
					}
				: {
						plotterOpened: false,
						confirmed: Boolean(project.plotCompletedAt),
						enpAlreadyPlotted: Boolean(project.plotCompletedAt),
					},
		appointmentId: project.appointmentId,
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
	}

	return resumable[0] ?? null
}
