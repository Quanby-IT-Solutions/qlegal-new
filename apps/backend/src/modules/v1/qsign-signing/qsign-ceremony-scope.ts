import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import type { SigningScope } from "@repo/contracts"
import { quicksignProjects } from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

export const CEREMONY_IN_MEETING_SCOPE_MESSAGE =
	"This document is signed and sealed in its session now. Open it from the session to sign."

type ProjectScopeRow = {
	appointmentId: string | null
	plotCompletedAt: Date | null
	signingMode: string | null
	signingProvider: string | null
}

/**
 * T-012: once a live QSign project is linked to its appointment (Prepare) with a completed
 * plot, its fields were copied to meeting scope, where every party signs and the ENP seals.
 * The seal merges ink from the scope it runs in only, so the quicksign copy can no longer
 * take a signature or a seal. Pre-signed, DocOnChain and unlinked projects are unchanged.
 */
export function quicksignCeremonyMovedToMeeting(project: ProjectScopeRow | undefined): boolean {
	return Boolean(
		project &&
		project.signingProvider === "qsign" &&
		project.signingMode !== "pre_signed" &&
		project.appointmentId &&
		project.plotCompletedAt
	)
}

export async function assertQuicksignCeremonyScopeOpen(
	reader: Pick<typeof db, "select">,
	scope: SigningScope
): Promise<void> {
	if (scope.kind !== "quicksign") return
	const [project] = await reader
		.select({
			appointmentId: quicksignProjects.appointmentId,
			plotCompletedAt: quicksignProjects.plotCompletedAt,
			signingMode: quicksignProjects.signingMode,
			signingProvider: quicksignProjects.signingProvider,
		})
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, scope.quicksignProjectId))
		.limit(1)
	if (quicksignCeremonyMovedToMeeting(project)) {
		throw new ORPCError("CONFLICT", {
			message: CEREMONY_IN_MEETING_SCOPE_MESSAGE,
			data: { code: "CEREMONY_IN_MEETING_SCOPE" },
		})
	}
}
