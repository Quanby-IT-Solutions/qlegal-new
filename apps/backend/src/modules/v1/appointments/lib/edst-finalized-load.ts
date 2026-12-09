import { and, eq, inArray, isNull, or } from "drizzle-orm"

import {
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	quicksignProjects,
} from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

import type { EdstAppointmentCompletion, EdstCertificateProject } from "./edst-finalized-state"

type SelectExecutor = Pick<typeof db, "select">

const appointmentCompletionColumns = {
	id: appointments.id,
	status: appointments.status,
	kind: appointments.kind,
	sessionMode: appointments.sessionMode,
	enbSigningStatus: appointments.enbSigningStatus,
}

const certificateProjectColumns = {
	id: quicksignProjects.id,
	documentFileObjectId: quicksignProjects.documentFileObjectId,
	appointmentId: quicksignProjects.appointmentId,
	status: quicksignProjects.status,
	completedAt: quicksignProjects.completedAt,
	notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
}

function uniqueIds(ids: Array<string | null | undefined>): string[] {
	const seen = new Set<string>()
	const result: string[] = []
	for (const id of ids) {
		const trimmed = id?.trim()
		if (!trimmed || seen.has(trimmed)) continue
		seen.add(trimmed)
		result.push(trimmed)
	}
	return result
}

function mergeById<T extends { id: string }>(current: T[], extra: T[]): T[] {
	const byId = new Map(current.map(row => [row.id, row]))
	for (const row of extra) byId.set(row.id, row)
	return [...byId.values()]
}

async function selectAppointments(
	executor: SelectExecutor,
	ids: string[]
): Promise<EdstAppointmentCompletion[]> {
	if (ids.length === 0) return []
	return executor
		.select(appointmentCompletionColumns)
		.from(appointments)
		.where(inArray(appointments.id, ids))
}

/**
 * The appointments one booking's eDST belongs to: the booking and its REN root, the root's
 * split REN children, and the review's approved / quote appointments (IEN payment shell).
 * Anything else that shares a file id is a different notarization.
 */
export async function loadEdstAppointmentScope(
	executor: SelectExecutor,
	args: { rootId: string; appointmentId: string }
): Promise<string[]> {
	const children = await executor
		.select({ id: appointments.id })
		.from(appointments)
		.where(eq(appointments.parentAppointmentId, args.rootId))
	const reviews = await executor
		.select({
			approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
			quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
		})
		.from(documentReviewRequests)
		.where(
			or(
				eq(documentReviewRequests.approvedAppointmentId, args.rootId),
				eq(documentReviewRequests.quoteAppointmentId, args.rootId)
			)
		)
	return uniqueIds([
		args.rootId,
		args.appointmentId,
		...children.map(row => row.id),
		...reviews.flatMap(row => [row.approvedAppointmentId, row.quoteAppointmentId]),
	])
}

/**
 * Appointments and DocOnChain projects that decide whether these eDST files are finalized.
 * Projects are matched by id, by the upload file, and by the review-file link so a signing
 * copy with a different file id still counts.
 */
export async function loadEdstFinalizedRecords(
	executor: SelectExecutor,
	args: {
		enpUserId: string
		appointmentIds: Array<string | null | undefined>
		files: Array<{ fileObjectId: string; quicksignProjectId?: string | null }>
	}
): Promise<{
	appointments: EdstAppointmentCompletion[]
	projects: EdstCertificateProject[]
	/** The appointments these files belong to; see `edstDocumentFinalized`. */
	scopeAppointmentIds: string[]
}> {
	const appointmentIds = uniqueIds(args.appointmentIds)
	const fileIds = uniqueIds(args.files.map(file => file.fileObjectId))
	const projectIds = uniqueIds(args.files.map(file => file.quicksignProjectId))
	let loadedAppointments = await selectAppointments(executor, appointmentIds)

	const byProjectId = projectIds.length > 0 ? inArray(quicksignProjects.id, projectIds) : undefined
	const byFileId =
		fileIds.length > 0 ? inArray(quicksignProjects.documentFileObjectId, fileIds) : undefined
	const projectMatch =
		byProjectId && byFileId ? or(byProjectId, byFileId) : (byProjectId ?? byFileId)

	const direct = projectMatch
		? await executor
				.select(certificateProjectColumns)
				.from(quicksignProjects)
				.where(and(eq(quicksignProjects.enpUserId, args.enpUserId), projectMatch))
		: []

	const viaReview =
		fileIds.length === 0
			? []
			: await executor
					.select(certificateProjectColumns)
					.from(documentReviewRequestFiles)
					.innerJoin(
						quicksignProjects,
						eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
					)
					.where(
						and(
							inArray(documentReviewRequestFiles.fileObjectId, fileIds),
							eq(quicksignProjects.enpUserId, args.enpUserId),
							isNull(documentReviewRequestFiles.removedAt)
						)
					)

	const projects = mergeById(direct, viaReview)
	const known = new Set(loadedAppointments.map(row => row.id))
	const extraIds = uniqueIds(
		projects.map(project => project.appointmentId).filter(id => id && !known.has(id))
	)
	if (extraIds.length > 0) {
		loadedAppointments = mergeById(loadedAppointments, await selectAppointments(executor, extraIds))
	}

	return { appointments: loadedAppointments, projects, scopeAppointmentIds: appointmentIds }
}
