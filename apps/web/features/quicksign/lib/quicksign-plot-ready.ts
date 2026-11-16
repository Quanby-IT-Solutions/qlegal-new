import { isQsignSigningProvider } from "@/features/qsign-signing/lib/signing-ui-data-source"

export type QuicksignPlotReadyInput = {
	signingProvider?: string | null
	doconchainProjectUuid?: string | null
	status?: string | null
	plotCompletedAt?: string | Date | null
}

/** True once create/initiate stamped a qsign row or a legacy DocOnChain UUID. */
export function hasQuicksignSigningProject(
	project: Pick<QuicksignPlotReadyInput, "signingProvider" | "doconchainProjectUuid"> | null | undefined
): boolean {
	if (!project) return false
	if (isQsignSigningProvider(project.signingProvider)) return true
	return Boolean(project.doconchainProjectUuid?.trim())
}

/**
 * Qsign placement does not use a DocOnChain project. Legacy providers still
 * need that uuid before the plotter can open.
 */
export function isQuicksignPlotReady(project: QuicksignPlotReadyInput | null | undefined): boolean {
	if (!project) return false
	const statusReady =
		project.status === "draft" ||
		project.status === "pending_signatures" ||
		Boolean(project.plotCompletedAt)
	if (!statusReady) return false
	return hasQuicksignSigningProject(project)
}
