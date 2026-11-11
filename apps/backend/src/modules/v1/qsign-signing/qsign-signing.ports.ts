/** Email MFA, the existing step-up check for completion. */
export const QSIGN_STEP_UP = Symbol("QSIGN_STEP_UP")

/** Existing principal → witness → ENP invite sender. */
export const QSIGN_NEXT_TURN = Symbol("QSIGN_NEXT_TURN")

export type QsignStepUp = {
	getStatus(opts: {
		userId: string
		sessionId: string
	}): Promise<{ enabled: boolean; mfaVerified: boolean }>
	verifyOtp(opts: { userId: string; sessionId: string; otp: string }): Promise<{ ok: true }>
}

export type QsignNextTurnNotifier = {
	sendSequentialIenInvitesIfDue(projectId: string): Promise<void>
}
