/**
 * IEN ENP signing helpers kept pure for tests.
 */

/**
 * Whether the ENP still owes the notarial certification before a field opens.
 *
 * Only meeting-scope ceremonies are gated server-side (qsign-signing assertMeetingAttestation).
 * The list endpoint reports `attestationRequired: false` for sessions where attestations do
 * not apply; until it loads we assume they do, so a tap never reaches the server without one.
 * The ENP confirms once per opening of the signing modal (same rule as /ien-sign).
 */
export function enpCertificationRequired(args: {
	meetingScope: boolean
	attestationRequired: boolean | undefined
	confirmedThisOpen: boolean
}): boolean {
	if (!args.meetingScope) return false
	if (args.attestationRequired === false) return false
	return !args.confirmedThisOpen
}

export type IenDocumentStepState = "done" | "current" | "upcoming"

export type IenDocumentStep = {
	key: "plot" | "parties" | "enp" | "notarized"
	label: string
	state: IenDocumentStepState
}

/**
 * The per-document progress strip on /ien-session: plot → parties sign → ENP seals →
 * notarized. Notarial book (ENB) confirmations run separately and are not a step here.
 */
export function resolveIenDocumentSteps(args: {
	isPreSigned: boolean
	plotDone: boolean
	linksSent: boolean
	partiesDone: boolean
	enpSigned: boolean
}): { steps: IenDocumentStep[]; next: string } {
	const partiesLabel = args.isPreSigned ? "Parties attest" : "Parties sign"
	const order: IenDocumentStep["key"][] = ["plot", "parties", "enp", "notarized"]
	const labels: Record<IenDocumentStep["key"], string> = {
		plot: "Plot fields",
		parties: partiesLabel,
		enp: "ENP seals",
		notarized: "Notarized",
	}
	const current: IenDocumentStep["key"] = !args.plotDone
		? "plot"
		: !args.partiesDone
			? "parties"
			: !args.enpSigned
				? "enp"
				: "notarized"
	const currentIndex = order.indexOf(current)
	const steps = order.map((key, index) => ({
		key,
		label: labels[key],
		state:
			current === "notarized" && key === "notarized"
				? ("done" as const)
				: index < currentIndex
					? ("done" as const)
					: index === currentIndex
						? ("current" as const)
						: ("upcoming" as const),
	}))
	const next =
		current === "plot"
			? "Next: add any witnesses, then plot the signature fields."
			: current === "parties"
				? !args.linksSent
					? args.isPreSigned
						? "Next: create the signing session."
						: "Next: set your signing location, then send the sign links."
					: args.isPreSigned
						? "Waiting for the parties to attest."
						: "Waiting for the parties to sign. Witness links unlock after the principal finishes."
				: current === "enp"
					? "Next: open Sign as notary (ENP) to confirm the certification and seal."
					: "Done. The notarized copy is ready below."
	return { steps, next }
}
