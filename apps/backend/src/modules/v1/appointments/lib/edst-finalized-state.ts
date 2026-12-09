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

/**
 * Projects that carry this file's certificate. Without a scope every project on the file or
 * its linked project id counts (legacy callers). With a scope, a project bound to another
 * appointment is ignored: a reused or re-uploaded file (often a pre-signed client upload
 * picked again from their documents) must not inherit an older booking's sealed certificate.
 * Unbound projects (`appointmentId` null, e.g. the pre-signed row) still count.
 */
function projectsForFile(
	file: EdstFinalizedFile,
	projects: EdstCertificateProject[],
	scope: ReadonlySet<string> | null
): EdstCertificateProject[] {
	return projects.filter(project => {
		const matches =
			project.documentFileObjectId === file.fileObjectId ||
			(file.quicksignProjectId !== null && project.id === file.quicksignProjectId)
		if (!matches) return false
		if (!scope || project.appointmentId === null) return true
		return scope.has(project.appointmentId)
	})
}

function completionAppointments(
	appointments: EdstAppointmentCompletion[],
	scope: ReadonlySet<string> | null
): EdstAppointmentCompletion[] {
	return scope ? appointments.filter(row => scope.has(row.id)) : appointments
}

/**
 * The booking's appointments plus the appointment of the project this file row links to by id
 * (an IEN signing appointment can differ from the review's payment shell). A project matched
 * only by a shared file id never widens the scope.
 */
function scopeSet(
	ids: ReadonlyArray<string | null | undefined> | undefined,
	file: EdstFinalizedFile,
	projects: EdstCertificateProject[]
): Set<string> | null {
	if (!ids) return null
	const scope = new Set(ids.map(id => id?.trim()).filter((id): id is string => Boolean(id)))
	for (const project of projects) {
		if (file.quicksignProjectId !== null && project.id === file.quicksignProjectId) {
			if (project.appointmentId) scope.add(project.appointmentId)
		}
	}
	return scope
}

/**
 * Read-only once the IEN appointment is completed and the certificate this act
 * requires is finalized. Acts with no dedicated certificate lock on appointment
 * completion alone. Does not rewrite stored receipts or certificates.
 *
 * `scopeAppointmentIds`: the appointments this eDST belongs to (the booking, its REN root and
 * linked review shells, plus the appointment of the file's linked project). Only they decide
 * completion, and only their projects (or unbound ones) decide the certificate, so another
 * appointment matched by the same file id never locks this one.
 */
export function edstDocumentFinalized(input: {
	appointments: EdstAppointmentCompletion[]
	file: EdstFinalizedFile
	projects: EdstCertificateProject[]
	scopeAppointmentIds?: ReadonlyArray<string | null | undefined>
}): boolean {
	const scope = scopeSet(input.scopeAppointmentIds, input.file, input.projects)
	if (!completionAppointments(input.appointments, scope).some(appointmentCountsAsCompleted)) {
		return false
	}
	if (
		!notarialCertificateRequired({
			documentType: input.file.documentType,
			notarizationType: input.file.notarizationType,
		})
	) {
		return true
	}
	return projectsForFile(input.file, input.projects, scope).some(quicksignCertificateFinalized)
}

/** The whole eDST card is read-only only when every stamped file is finalized. */
export function edstSetFinalized(input: {
	appointments: EdstAppointmentCompletion[]
	files: EdstFinalizedFile[]
	projects: EdstCertificateProject[]
	scopeAppointmentIds?: ReadonlyArray<string | null | undefined>
}): boolean {
	if (input.files.length === 0) return false
	return input.files.every(file =>
		edstDocumentFinalized({
			appointments: input.appointments,
			file,
			projects: input.projects,
			scopeAppointmentIds: input.scopeAppointmentIds,
		})
	)
}
