import type { SigningScope } from "@repo/contracts"
import type { FrameSkipReport } from "@repo/notarial-pdf"

import type { HeldEnpKeystore } from "./qsign-signing.enp"
import type { SigningTx } from "./qsign-signing.lock"

/** Email MFA, the existing step-up check for completion. */
export const QSIGN_STEP_UP = Symbol("QSIGN_STEP_UP")

/** Existing principal → witness → ENP invite sender. */
export const QSIGN_NEXT_TURN = Symbol("QSIGN_NEXT_TURN")

/**
 * Notary seal seam (QUA-504 / FEAT-008). The completion transaction calls
 * `complete` after the parent-row lock and before it commits. The passphrase
 * and the p12 are not on this context and must not be logged.
 */
export const QSIGN_ENP_HANDOFF = Symbol("QSIGN_ENP_HANDOFF")

export type EnpHandoffContext = {
	tx: SigningTx
	scope: SigningScope
	signingProvider: string | null
	actorUserId: string
	signedAt: Date
}

/** What a seal reports back: the frame parts the sealed package went out without (QUA-630). */
export type EnpHandoffResult = { frameSkips: FrameSkipReport[] }

export type QsignEnpHandoff = {
	/**
	 * Run inside the notary completion transaction. Call `persistCeremony` only
	 * when the seal can commit with the notary signature. Throw to roll the
	 * transaction back so the notary is not recorded as signed.
	 */
	complete(
		ctx: EnpHandoffContext,
		persistCeremony: () => Promise<void>,
		material?: HeldEnpKeystore
	): Promise<EnpHandoffResult | void>
}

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

/** Meeting ENB auto-record after qsign Complete (parity with DocOnChain seal path). */
export const QSIGN_ENB_SYNC = Symbol("QSIGN_ENB_SYNC")

export type QsignEnbSync = {
	syncProgressiveEnbAfterDocumentSigning(
		appointmentId: string,
		documentFileObjectId: string
	): Promise<void>
	autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId: string): Promise<void>
}
