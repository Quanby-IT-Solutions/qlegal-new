import { eq } from "drizzle-orm"

import {
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	quicksignProjects,
} from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

export type QsignSessionMode = "remote" | "in_person" | "hybrid"

/**
 * T-012 (Ken): the single-plot behaviour (signer rows kept across a roster sync, the plot kept
 * and copied to meeting scope, the meeting-scope seal, the post-Send roster lock and the ENP
 * row on load) applies to IEN QSign only: a live (not pre-signed) QSign project whose session
 * is in person. REN and hybrid on QSign, DocOnChain and pre-signed keep the pre-T-012 paths.
 *
 * The session mode is server data, never the client's: `appointments.session_mode` of the
 * project's linked appointment, or, before Prepare links one, `document_review_requests.
 * session_mode` of the review the project belongs to (it is copied onto the appointment). A
 * project with neither (a standalone QuickSign draft before Finalize picks its mode) is not
 * known to be IEN, so it keeps the old behaviour until it is linked.
 */
export function isQsignIenSinglePlot(
	project: { signingProvider: string | null | undefined; preSigned: boolean },
	session: { sessionMode: string | null | undefined } | null | undefined
): boolean {
	return (
		project.signingProvider === "qsign" &&
		!project.preSigned &&
		session?.sessionMode === "in_person"
	)
}

type Reader = Pick<typeof db, "select">

/** `appointments.session_mode` of one appointment, or null when it does not exist. */
export async function loadAppointmentSessionMode(
	reader: Reader,
	appointmentId: string
): Promise<QsignSessionMode | null> {
	const [apt] = await reader
		.select({ sessionMode: appointments.sessionMode })
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	return apt?.sessionMode ?? null
}

/** The server-side session mode for a QuickSign project (see {@link isQsignIenSinglePlot}). */
export async function loadQsignProjectSessionMode(
	reader: Reader,
	projectId: string
): Promise<QsignSessionMode | null> {
	const [linked] = await reader
		.select({ sessionMode: appointments.sessionMode })
		.from(quicksignProjects)
		.innerJoin(appointments, eq(appointments.id, quicksignProjects.appointmentId))
		.where(eq(quicksignProjects.id, projectId))
		.limit(1)
	if (linked) return linked.sessionMode
	const [review] = await reader
		.select({ sessionMode: documentReviewRequests.sessionMode })
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(eq(documentReviewRequestFiles.quicksignProjectId, projectId))
		.limit(1)
	return review?.sessionMode ?? null
}
