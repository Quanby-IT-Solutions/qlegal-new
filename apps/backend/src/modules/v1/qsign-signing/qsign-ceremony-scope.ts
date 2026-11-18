import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import type { SigningScope } from "@repo/contracts"
import { quicksignProjects } from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

import {
	isQsignIenSinglePlot,
	loadAppointmentSessionMode,
} from "../quicksign/lib/qsign-ien-single-plot"

export const CEREMONY_IN_MEETING_SCOPE_MESSAGE =
	"This document is signed and sealed in its session now. Open it from the session to sign."

type ProjectScopeRow = {
	appointmentId: string | null
	plotCompletedAt: Date | null
	signingMode: string | null
	signingProvider: string | null
	/** `appointments.session_mode` of the linked appointment. */
	sessionMode: string | null
}

/**
 * T-012: once a live IEN QSign project is linked to its appointment (Prepare) with a completed
 * plot, its fields were copied to meeting scope, where every party signs and the ENP seals.
 * The seal merges ink from the scope it runs in only, so the quicksign copy can no longer
 * take a signature or a seal. REN, hybrid, pre-signed, DocOnChain and unlinked projects are
 * unchanged (see isQsignIenSinglePlot).
 */
export function quicksignCeremonyMovedToMeeting(project: ProjectScopeRow | undefined): boolean {
	return Boolean(
		project &&
		isQsignIenSinglePlot(
			{
				signingProvider: project.signingProvider,
				preSigned: project.signingMode === "pre_signed",
			},
			project
		) &&
		project.appointmentId &&
		project.plotCompletedAt
	)
}

export async function assertQuicksignCeremonyScopeOpen(
	reader: Pick<typeof db, "select">,
	scope: SigningScope
): Promise<void> {
	if (scope.kind !== "quicksign") return
	// Read only what decides IEN first. A non-IEN project (REN, hybrid, DocOnChain, pre-signed,
	// unlinked) returns here without reading the appointment or the plot, exactly as before T-012.
	const [project] = await reader
		.select({
			appointmentId: quicksignProjects.appointmentId,
			signingMode: quicksignProjects.signingMode,
			signingProvider: quicksignProjects.signingProvider,
		})
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, scope.quicksignProjectId))
		.limit(1)
	if (!project?.appointmentId) return
	const live = {
		signingProvider: project.signingProvider,
		preSigned: project.signingMode === "pre_signed",
	}
	if (!isQsignIenSinglePlot(live, { sessionMode: "in_person" })) return
	const sessionMode = await loadAppointmentSessionMode(reader, project.appointmentId)
	if (!isQsignIenSinglePlot(live, { sessionMode })) return
	const [plot] = await reader
		.select({ plotCompletedAt: quicksignProjects.plotCompletedAt })
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, scope.quicksignProjectId))
		.limit(1)
	if (
		quicksignCeremonyMovedToMeeting({
			...project,
			sessionMode,
			plotCompletedAt: plot?.plotCompletedAt ?? null,
		})
	) {
		throw new ORPCError("CONFLICT", {
			message: CEREMONY_IN_MEETING_SCOPE_MESSAGE,
			data: { code: "CEREMONY_IN_MEETING_SCOPE" },
		})
	}
}
