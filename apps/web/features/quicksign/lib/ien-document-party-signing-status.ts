type IenDocumentSignerStatusRow = {
	role: "principal" | "witness" | "notary"
	status?: string | null
	signedAt?: string | null
}

type IenDocumentProjectSignatoryRow = {
	role: "principal" | "witness" | "notary"
	signedAt?: string | null
}

export function resolveIenDocumentPartySigningStatus(args: {
	projectSignatories?: IenDocumentProjectSignatoryRow[] | null
	meetingSigners?: IenDocumentSignerStatusRow[] | null
	witnessStatusesFromFinalize?: Array<{ hasSigned: boolean }> | null
	quoteWitnessCount: number
}): {
	principalSigned: boolean
	witnessesSigned: boolean
	partiesDocumentComplete: boolean
} {
	const meetingPrincipals = args.meetingSigners?.filter(s => s.role === "principal") ?? []
	const projectPrincipals = args.projectSignatories?.filter(s => s.role === "principal") ?? []
	const unsignedProjectPrincipals = projectPrincipals.filter(s => !s.signedAt)
	const meetingSignerFinished = (s: IenDocumentSignerStatusRow) =>
		s.status === "signed" || Boolean(s.signedAt)
	const principalSigned =
		unsignedProjectPrincipals.length > 0
			? meetingPrincipals.length >= projectPrincipals.length &&
				meetingPrincipals.every(meetingSignerFinished)
			: meetingPrincipals.length > 0
				? meetingPrincipals.every(meetingSignerFinished)
				: projectPrincipals.length > 0
					? projectPrincipals.every(s => Boolean(s.signedAt))
					: false

	const meetingWitnesses = args.meetingSigners?.filter(s => s.role === "witness") ?? []
	const projectWitnesses = args.projectSignatories?.filter(s => s.role === "witness") ?? []
	const finalizedWitnesses = args.witnessStatusesFromFinalize ?? []
	const hasWitnesses =
		meetingWitnesses.length > 0 ||
		projectWitnesses.length > 0 ||
		finalizedWitnesses.length > 0 ||
		args.quoteWitnessCount > 0
	const unsignedProjectWitnesses = projectWitnesses.filter(s => !s.signedAt)
	const witnessesSigned = !hasWitnesses
		? true
		: unsignedProjectWitnesses.length > 0
			? meetingWitnesses.length >= projectWitnesses.length &&
				meetingWitnesses.every(meetingSignerFinished)
			: meetingWitnesses.length > 0
				? meetingWitnesses.every(meetingSignerFinished)
				: projectWitnesses.length > 0
					? projectWitnesses.every(s => Boolean(s.signedAt))
					: finalizedWitnesses.length > 0
						? finalizedWitnesses.every(w => w.hasSigned)
						: false

	return {
		principalSigned,
		witnessesSigned,
		partiesDocumentComplete: principalSigned && witnessesSigned,
	}
}

export function resolveEffectiveIenDocumentLinksSent(args: {
	isPreSigned: boolean
	appointmentPrepared: boolean
	inviteLinksSent: boolean
	meetingSigners?: IenDocumentSignerStatusRow[] | null
}): boolean {
	// Pre-signed / mixed IEN: the appointment is often linked before attestation or
	// signing invites go out. Only principalSigningInviteSentAt (inviteLinksSent) means
	// email + Messages were actually dispatched.
	if (args.isPreSigned) return args.inviteLinksSent
	if (args.inviteLinksSent) return true
	if (!args.appointmentPrepared) return false
	return Boolean(args.meetingSigners?.some(s => s.status === "signed" || Boolean(s.signedAt)))
}

export type IenSessionHeadlinePhase = "plotting" | "client_signing" | "enp_signing" | "complete"

const HEADLINE_PHASE_RANK: Record<IenSessionHeadlinePhase, number> = {
	plotting: 0,
	client_signing: 1,
	enp_signing: 2,
	complete: 3,
}

/** Earliest unfinished stage on one document. Session completion is decided separately. */
export function resolveIenDocumentHeadlinePhase(args: {
	plotDone: boolean
	clientDone: boolean
	enpSigned: boolean
}): IenSessionHeadlinePhase {
	if (!args.plotDone) return "plotting"
	if (!args.clientDone) return "client_signing"
	if (!args.enpSigned) return "enp_signing"
	return "complete"
}

/**
 * Session title follows the earliest document still in progress.
 * Congratulations waits for the session-level "IEN notarization complete" state,
 * including pre-signed ENB signing after every document is sealed.
 */
export function aggregateIenSessionHeadlinePhase(
	phases: readonly IenSessionHeadlinePhase[],
	notarizationComplete: boolean
): IenSessionHeadlinePhase {
	if (notarizationComplete) return "complete"
	if (phases.length === 0) return "plotting"

	let earliest: IenSessionHeadlinePhase = "complete"
	for (const phase of phases) {
		if (HEADLINE_PHASE_RANK[phase] < HEADLINE_PHASE_RANK[earliest]) earliest = phase
	}
	return earliest === "complete" ? "enp_signing" : earliest
}

export function ienSessionHeadlineTitle(phase: IenSessionHeadlinePhase): string {
	switch (phase) {
		case "plotting":
			return "Plot signature"
		case "client_signing":
			return "Client Signing"
		case "enp_signing":
			return "Sign as ENP"
		case "complete":
			return "Congratulations!"
	}
}

export function shouldShowIenLiveSigningPanel(args: {
	isPreSigned: boolean
	effectiveLinksSent: boolean
	signerLinksCount: number
	enpReadyToSign: boolean
	enpSigned: boolean
}): boolean {
	if (args.isPreSigned || !args.effectiveLinksSent) return false
	return args.signerLinksCount > 0 || args.enpReadyToSign || args.enpSigned
}

export function resolveIenDocumentEnpSigned(args: {
	isPreSigned: boolean
	localEnpSigned: boolean
	projectSigningComplete?: boolean | null
	meetingCompleted?: boolean | null
	presignedUsesDoconchainSeal: boolean
	enpSignedValidForPresignedSeal: boolean
	projectNotarySignedAt?: string | null
	meetingNotarySignedAt?: string | null
	meetingNotaryStatus?: string | null
}): boolean {
	if (args.isPreSigned) {
		return (
			args.localEnpSigned ||
			args.projectSigningComplete === true ||
			args.meetingCompleted === true ||
			(args.presignedUsesDoconchainSeal
				? args.enpSignedValidForPresignedSeal
				: args.meetingNotaryStatus === "signed" || Boolean(args.projectNotarySignedAt))
		)
	}

	return (
		args.localEnpSigned ||
		Boolean(args.projectNotarySignedAt) ||
		Boolean(args.meetingNotarySignedAt) ||
		args.meetingNotaryStatus === "signed"
	)
}
