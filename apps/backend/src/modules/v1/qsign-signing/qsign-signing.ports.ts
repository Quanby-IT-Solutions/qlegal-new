import type { SigningScope } from "@repo/contracts"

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
	): Promise<void>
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

/**
 * Realtime nudge after a signer completes, so the next signer's card swaps "Waiting for …" for
 * their button without a manual refresh. Best effort: the completion has already committed.
 */
export const QSIGN_SIGNING_UPDATED = Symbol("QSIGN_SIGNING_UPDATED")

export type QsignSigningUpdatedNotifier = {
	emitMeetingSigningUpdated(appointmentId: string, documentFileObjectId?: string): Promise<void>
}
