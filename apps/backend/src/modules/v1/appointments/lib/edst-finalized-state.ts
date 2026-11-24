import { resolveDoconchainNotarialTemplate } from "@/utils/doconchain-notarial-template"

/**
 * Same completion line as the ENP overview: a session that has ended, or an IEN
 * QuickSign whose notarial-book signing is finished.
 */
export type EdstAppointmentCompletion = {
	id: string
	status: string
	kind: string
	sessionMode: string
	enbSigningStatus: string
}

/** DocOnChain project signals already used to treat an in-person session as sealed. */
export type EdstCertificateProject = {
	id: string
	documentFileObjectId: string
	appointmentId: string | null
	status: string
	completedAt: Date | null
	notarizedFileObjectId: string | null
}

export type EdstFinalizedFile = {
	fileObjectId: string
	documentType: string | null
	notarizationType: string | null
	quicksignProjectId: string | null
}

export const EDST_FINALIZED_READONLY_MESSAGE =
	"eDST details are read-only after this IEN notarization is complete and its notarial certificate is finalized."

export function appointmentCountsAsCompleted(row: EdstAppointmentCompletion): boolean {
	if (row.status === "ended") return true
	return (
		row.kind === "quicksign" &&
		row.sessionMode === "in_person" &&
		row.enbSigningStatus === "completed"
	)
}

/**
 * Dedicated notarial certificate (jurat, acknowledgment, land contract).
 * Template 0 is the default act with no separate certificate.
 */
export function notarialCertificateRequired(input: {
	documentType?: string | null
	notarizationType?: string | null
}): boolean {
	return (
		resolveDoconchainNotarialTemplate({
			documentType: input.documentType,
			notarizationType: input.notarizationType,
		}) !== 0
	)
}

export function quicksignCertificateFinalized(
	project: Pick<EdstCertificateProject, "status" | "completedAt" | "notarizedFileObjectId">
): boolean {
	return (
		project.status === "completed" ||
		project.completedAt !== null ||
		Boolean(project.notarizedFileObjectId?.trim())
	)
}

function projectsForFile(
	file: EdstFinalizedFile,
	projects: EdstCertificateProject[]
): EdstCertificateProject[] {
	return projects.filter(
		project =>
			project.documentFileObjectId === file.fileObjectId ||
			(file.quicksignProjectId !== null && project.id === file.quicksignProjectId)
	)
}

/**
 * Read-only once the IEN appointment is completed and the certificate this act
 * requires is finalized. Acts with no dedicated certificate lock on appointment
 * completion alone. Does not rewrite stored receipts or certificates.
 */
export function edstDocumentFinalized(input: {
	appointments: EdstAppointmentCompletion[]
	file: EdstFinalizedFile
	projects: EdstCertificateProject[]
}): boolean {
	if (!input.appointments.some(appointmentCountsAsCompleted)) return false
	if (
		!notarialCertificateRequired({
			documentType: input.file.documentType,
			notarizationType: input.file.notarizationType,
		})
	) {
		return true
	}
	return projectsForFile(input.file, input.projects).some(quicksignCertificateFinalized)
}

/** The whole eDST card is read-only only when every stamped file is finalized. */
export function edstSetFinalized(input: {
	appointments: EdstAppointmentCompletion[]
	files: EdstFinalizedFile[]
	projects: EdstCertificateProject[]
}): boolean {
	if (input.files.length === 0) return false
	return input.files.every(file =>
		edstDocumentFinalized({
			appointments: input.appointments,
			file,
			projects: input.projects,
		})
	)
}
