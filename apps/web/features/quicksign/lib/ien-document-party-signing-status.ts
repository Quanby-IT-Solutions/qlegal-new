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
	const principalSigned =
		meetingPrincipals.length > 0
			? meetingPrincipals.every(s => s.status === "signed" || Boolean(s.signedAt))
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
	const witnessesSigned = !hasWitnesses
		? true
		: meetingWitnesses.length > 0
			? meetingWitnesses.every(s => s.status === "signed" || Boolean(s.signedAt))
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
	if (args.isPreSigned) return args.appointmentPrepared
	if (args.inviteLinksSent) return true
	if (!args.appointmentPrepared) return false
	return Boolean(args.meetingSigners?.some(s => s.status === "signed" || Boolean(s.signedAt)))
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
