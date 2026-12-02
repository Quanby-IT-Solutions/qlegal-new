import type { SigningScope } from "@repo/contracts"

export type IenEnpCeremonyTarget =
	| { status: "ready"; scope: SigningScope; fieldOwnerId: string }
	| { status: "loading" }
	/** A query the target needs failed; the card offers Retry instead of waiting forever. */
	| { status: "error" }

/**
 * T-012 (Ken): the single-plot behaviour is IEN-only: a live (not pre-signed) QSign document
 * in an in-person session. Mirrors the server's isQsignIenSinglePlot for the UI only; the
 * server decides from its own appointment and review rows and refuses anything else.
 */
export function isIenSinglePlotSession(
	liveQsign: boolean,
	sessionMode: string | null | undefined
): boolean {
	return liveQsign && sessionMode === "in_person"
}

/**
 * T-012: which copy of the document the ENP's "Sign & seal" ceremony opens.
 *
 * Once a live IEN QSign document is linked to its appointment (Prepare) and its plot is sent
 * (plotCompletedAt), the parties sign the meeting-scope copy and the seal merges ink from the
 * scope it runs in, so the ENP signs and seals there too. This is exactly when the server's
 * qsign-ceremony-scope guard refuses the quicksign copy (IEN, appointmentId and
 * plotCompletedAt), so there is no fallback: until the session mode, document and ENP profile
 * are loaded the action waits. A cleared plot (before Send), REN, hybrid, pre-signed and
 * unlinked documents keep the pre-T-012 target: the quicksign copy, owned by the notary row.
 */
export function resolveIenEnpCeremonyTarget(args: {
	projectId: string
	/** False while the QuickSign project is still loading: nothing is decided until it is. */
	projectLoaded: boolean
	/** The project query failed with no data: an error (Retry), not an endless wait. */
	projectLoadError?: boolean
	/** The appointment or ENP profile query failed (the target cannot finish loading). */
	loadError?: boolean
	liveQsign: boolean
	appointmentId: string | null | undefined
	/** The linked appointment's session mode; undefined while it loads. */
	sessionMode: string | null | undefined
	/** The QuickSign project's plotCompletedAt (the server guard reads the same column). */
	plotCompletedAt: string | Date | null | undefined
	documentFileId: string | null | undefined
	enpProfileId: string | null | undefined
	notarySignerId: string | null | undefined
}): IenEnpCeremonyTarget {
	// The project query error is checked first, so a failed project is never stuck on loading.
	if (!args.projectLoaded && args.projectLoadError) return { status: "error" }
	if (!args.projectLoaded) return { status: "loading" }
	const waiting = (): IenEnpCeremonyTarget =>
		args.loadError ? { status: "error" } : { status: "loading" }
	if (args.liveQsign && args.appointmentId && args.plotCompletedAt) {
		if (!args.sessionMode) return waiting()
		if (isIenSinglePlotSession(args.liveQsign, args.sessionMode)) {
			if (!args.documentFileId || !args.enpProfileId) return waiting()
			return {
				status: "ready",
				scope: {
					kind: "meeting",
					appointmentId: args.appointmentId,
					documentFileObjectId: args.documentFileId,
				},
				fieldOwnerId: args.enpProfileId,
			}
		}
	}
	return {
		status: "ready",
		scope: { kind: "quicksign", quicksignProjectId: args.projectId },
		fieldOwnerId: args.notarySignerId ?? "",
	}
}
