/**
 * IEN ENP signing helpers kept pure for tests.
 */

/**
 * Whether the ENP still owes the notarial certification before location verification is ready.
 *
 * `ienDocument`: the ceremony signs a document of an IEN appointment, either its meeting copy
 * or (pre-signed) its QuickSign copy. The server gates both (qsign-signing
 * assertMeetingAttestation). The ENP certifies ONCE PER IEN SESSION: the server reports
 * `viewerEnpSessionAttested` once any document of the session has their certification, and
 * accepts it for the other documents. `attestationRequired: false` means attestations do not
 * apply. Until the list loads we assume it is owed, so the location card stays locked until the
 * list confirms the ENP's session attestation.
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
 * The per-document stepper on /ien-session: witnesses → plot fields → parties sign → ENP seal,
 * each with a status or lock reason, plus
 * the one thing to do next. Notarial book (ENB) confirmations run separately.
 */
export function resolveIenDocumentSteps(args: {
	isPreSigned: boolean
	signersReady: boolean
	plotDone: boolean
	linksSent: boolean
	partiesDone: boolean
	enpSigned: boolean
	/**
	 * RON-216: a Certified True Copy is certified by the ENP alone. Witnesses, plotting and party
	 * signing do not apply; the system signs and seals the certificate page. `partiesDone` then
	 * means the session is prepared and the ENP can seal.
	 */
	enpOnly?: boolean
}): {
	steps: IenDocumentStep[]
	currentIndex: number
	next: string
	nextAction: "sign_enp" | null
} {
	if (args.enpOnly) return resolveEnpOnlyDocumentSteps(args)
	const witnessesDone = args.signersReady || args.plotDone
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
			label: "Parties sign",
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

export const CTC_STEP_NOT_NEEDED_HINT = "Not needed for a certified copy"

/** RON-216: Certified True Copy: straight to ENP seal; the other steps are not needed. */
function resolveEnpOnlyDocumentSteps(args: {
	partiesDone: boolean
	enpSigned: boolean
}): ReturnType<typeof resolveIenDocumentSteps> {
	const skipped = (key: "witnesses" | "plot" | "parties", label: string): IenDocumentStep => ({
		key,
		label,
		state: "done",
		hint: CTC_STEP_NOT_NEEDED_HINT,
	})
	const ready = args.partiesDone
	const steps: IenDocumentStep[] = [
		skipped("witnesses", "Witnesses"),
		skipped("plot", "Plot fields"),
		skipped("parties", "Parties sign"),
		{
			key: "enp",
			label: "ENP seal",
			state: args.enpSigned ? "done" : "current",
			hint: args.enpSigned ? "Sealed" : ready ? "Your turn" : "Preparing the session",
		},
	]
	const currentIndex = args.enpSigned ? steps.length : steps.length - 1
	const next = args.enpSigned
		? "Certified. The certified copy is released to the principal."
		: ready
			? "Sign and seal the Certification of True Copy as notary (ENP). No fields to plot and no other signers."
			: "Preparing the certification session…"
	return {
		steps,
		currentIndex,
		next,
		nextAction: !args.enpSigned && ready ? "sign_enp" : null,
	}
}

/**
 * Once every pre-signed principal attested and every other party signed, the ENP goes
 * straight to the seal. A step the ENP picked earlier (Parties sign after plotting, or a
 * step reviewed by hand) is dropped so the stepper lands on ENP seal; a pick of ENP seal is
 * kept. Returns the step to show, or null to follow the stepper's current step.
 */
export function ienStageAfterPartiesDone<Key extends string>(args: {
	selectedStage: Key | null
	enpReadyToSign: boolean
	enpSigned: boolean
}): Key | null {
	if (!args.enpReadyToSign || args.enpSigned) return args.selectedStage
	if (args.selectedStage === null || args.selectedStage === "enp") return args.selectedStage
	return null
}
