import type { NextStep } from "./next-step-guidance"

/** The four stages of a scheduled REN / meeting transaction, shown in the status banner. */
export const SESSION_PROGRESS_STEPS = [
	"Approved",
	"Session link via QChat",
	"Signing",
	"Completed",
] as const

export type SessionProgressViewer = "client" | "enp"

/** Index of the "Signing" step. */
export const SESSION_PROGRESS_SIGNING_INDEX = 2

export type SessionProgressInput = {
	notarizationComplete: boolean
	/** Appointment status of the approved meeting (`confirmed`, `in_session`, `ended`, …). */
	meetingStatus: string | null | undefined
	/** The session is live and the viewer can rejoin it. */
	sessionLive: boolean
	/** The start window is open (the lobby link is available). */
	startWindowOpen: boolean
}

/**
 * Index of the step the transaction is on. Steps before it are done.
 * Returns {@link SESSION_PROGRESS_STEPS}.length when everything is complete.
 * Same mapping for the client and the ENP: scheduled/approved → session link,
 * session open → signing, all signed → completed.
 */
export function sessionProgressIndex(input: SessionProgressInput): number {
	if (input.notarizationComplete || input.meetingStatus === "ended") {
		return SESSION_PROGRESS_STEPS.length
	}
	if (input.sessionLive || input.meetingStatus === "in_session" || input.startWindowOpen) {
		return SESSION_PROGRESS_SIGNING_INDEX
	}
	return 1
}

export type SessionProgressTone = "signing" | "completed"

/** Banner tone for a progress index; the session-link stage keeps the banner's own label. */
export function sessionProgressTone(index: number): SessionProgressTone | undefined {
	if (index >= SESSION_PROGRESS_STEPS.length) return "completed"
	if (index === SESSION_PROGRESS_SIGNING_INDEX) return "signing"
	return undefined
}

const SIGNING_INSTRUCTION: Record<SessionProgressViewer, string> = {
	client: "The session is open. Join to sign the document.",
	enp: "The session is open. Start or join it to sign the document.",
}
/** ENP guidance labels for the Start button; they are status text, not a call to action. */
const SESSION_START_ACTIONS: readonly string[] = ["Start session", "Start consultation"]
const COMPLETED_INSTRUCTION = "All parties have signed. This transaction is complete."

/**
 * Banner copy for the Signing and Completed stages. Guidance that carries a real
 * action (e.g. "Confirm notarial book", "Download document") is left untouched so no
 * existing call to action is lost; only status text (including the ENP "Start session"
 * label, which the Start button already covers) is replaced.
 */
export function sessionProgressStep(
	step: NextStep,
	index: number,
	viewer: SessionProgressViewer
): NextStep {
	if (step.action && !SESSION_START_ACTIONS.includes(step.action)) return step
	if (index >= SESSION_PROGRESS_STEPS.length) {
		return { action: null, instruction: COMPLETED_INSTRUCTION, waitingOnOthers: false }
	}
	if (index === SESSION_PROGRESS_SIGNING_INDEX) {
		return { action: null, instruction: SIGNING_INSTRUCTION[viewer], waitingOnOthers: false }
	}
	return step
}

export type SessionProgressVisibilityInput = {
	viewer: SessionProgressViewer
	/** An approved meeting-path request with a live (not cancelled/declined) meeting. */
	isApprovedMeeting: boolean
	meetingStopped: boolean
	isConsultation: boolean
	/** Split REN children each run their own session; the parent has no single progress. */
	hasSplitRenChildren: boolean
	/** Client only: a hybrid IEN booking signs through the IEN flow, not the meeting. */
	clientUsesIenSigning: boolean
	/** ENP only: the viewer is the assigned ENP. */
	isAssignedEnp: boolean
}

export function shouldShowSessionProgress(input: SessionProgressVisibilityInput): boolean {
	if (
		!input.isApprovedMeeting ||
		input.meetingStopped ||
		input.isConsultation ||
		input.hasSplitRenChildren
	) {
		return false
	}
	return input.viewer === "client" ? !input.clientUsesIenSigning : input.isAssignedEnp
}
