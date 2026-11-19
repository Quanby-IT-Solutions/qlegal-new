/**
 * IEN ENP signing helpers kept pure for tests.
 */

/**
 * Whether the ENP still owes the notarial certification before a field opens.
 *
 * `ienDocument`: the ceremony signs a document of an IEN appointment, either its meeting copy
 * or (pre-signed) its QuickSign copy. The server gates both (qsign-signing
 * assertMeetingAttestation). The ENP certifies ONCE PER IEN SESSION: the server reports
 * `viewerEnpSessionAttested` once any document of the session has their certification, and
 * accepts it for the other documents. `attestationRequired: false` means attestations do not
 * apply. Until the list loads we assume it is owed, so a tap never reaches the server without
 * one (the card waits for the list).
 */
export function enpCertificationRequired(args: {
	ienDocument: boolean
	attestationRequired: boolean | undefined
	sessionAttested: boolean
}): boolean {
	if (!args.ienDocument) return false
	if (args.attestationRequired === false) return false
	return !args.sessionAttested
}

/**
 * What the step guide says about the certification: still owed, confirmed earlier this
 * session, or not part of this ceremony at all (never "already confirmed" when it was not).
 */
export type EnpCertificationGuide = "owed" | "confirmed" | "not_applicable"

export function enpCertificationGuide(args: {
	ienDocument: boolean
	attestationRequired: boolean | undefined
	sessionAttested: boolean
	loading: boolean
}): EnpCertificationGuide {
	if (!args.ienDocument || args.attestationRequired === false) return "not_applicable"
	if (args.loading || !args.sessionAttested) return "owed"
	return "confirmed"
}

/** The ENP passed today's liveness + location for this session (same rule as /ien-sign). */
export function enpPresenceSatisfied(
	presence:
		| { gateOpen: boolean; self: { livenessPassed?: boolean; locationVerified?: boolean } }
		| undefined
): boolean {
	if (!presence) return false
	return (
		presence.gateOpen || Boolean(presence.self.livenessPassed && presence.self.locationVerified)
	)
}

export type IenDocumentStepState = "done" | "current" | "locked"

export type IenDocumentStep = {
	key: "witnesses" | "plot" | "parties" | "enp"
	label: string
	state: IenDocumentStepState
	/** Status under the label: what is happening, or why the step is locked. */
	hint: string
}

/**
 * The per-document stepper on /ien-session: witnesses → plot fields → parties sign
 * ("Attestation" on pre-signed documents) → ENP seal, each with a status or lock reason, plus
 * the one thing to do next. Notarial book (ENB) confirmations run separately.
 */
export function resolveIenDocumentSteps(args: {
	isPreSigned: boolean
	signersReady: boolean
	plotDone: boolean
	linksSent: boolean
	partiesDone: boolean
	enpSigned: boolean
}): {
	steps: IenDocumentStep[]
	currentIndex: number
	next: string
	nextAction: "sign_enp" | null
} {
	const witnessesDone = args.signersReady || args.plotDone
	const partiesLabel = args.isPreSigned ? "Attestation" : "Parties sign"
	const steps: IenDocumentStep[] = [
		{
			key: "witnesses",
			label: "Witnesses",
			state: witnessesDone ? "done" : "current",
			hint: witnessesDone ? "Signers saved" : "Add or confirm signers",
		},
		{
			key: "plot",
			label: "Plot fields",
			state: args.plotDone ? "done" : witnessesDone ? "current" : "locked",
			hint: args.plotDone
				? "Fields plotted"
				: witnessesDone
					? "Plot the fields"
					: "Save signers first",
		},
		{
			key: "parties",
			label: partiesLabel,
			state: args.partiesDone ? "done" : args.plotDone ? "current" : "locked",
			hint: args.partiesDone
				? args.isPreSigned
					? "Everyone attested"
					: "Everyone signed"
				: !args.plotDone
					? "Plot fields first"
					: !args.linksSent
						? args.isPreSigned
							? "Create the session"
							: "Send sign links"
						: args.isPreSigned
							? "Waiting on attestations"
							: "Waiting on parties",
		},
		{
			key: "enp",
			label: "ENP seal",
			state: args.enpSigned ? "done" : args.partiesDone ? "current" : "locked",
			hint: args.enpSigned
				? "Sealed"
				: args.partiesDone
					? "Your turn"
					: args.isPreSigned
						? "After attestation"
						: "After parties sign",
		},
	]
	const firstOpen = steps.findIndex(step => step.state !== "done")
	const currentIndex = firstOpen === -1 ? steps.length : firstOpen
	const current = steps[currentIndex]?.key
	const next =
		current === "witnesses"
			? "Add any witnesses and save the signers for this document."
			: current === "plot"
				? "Plot the signature fields."
				: current === "parties"
					? !args.linksSent
						? args.isPreSigned
							? "Create the signing session so the parties can attest."
							: "Set your signing location, then send the sign links."
						: args.isPreSigned
							? "Waiting for the parties to attest."
							: "Waiting for the parties to sign. Witness links unlock after the principal finishes."
					: current === "enp"
						? "Everyone is done. Sign and seal as notary (ENP)."
						: "Notarized. The notarized copy is ready below."
	return { steps, currentIndex, next, nextAction: current === "enp" ? "sign_enp" : null }
}
