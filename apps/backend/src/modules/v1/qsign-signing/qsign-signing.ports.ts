import type { SigningScope } from "@repo/contracts"
import type { FrameSkipReport } from "@repo/notarial-pdf"

import type { KycLogsSource } from "@/common/notarial/qlegal-notarial-render-adapter"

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
	/** What `prepare` returned. Absent when the handoff has no prepare step. */
	prepared?: EnpHandoffPrepared
}

/**
 * Work the seal needs from the pool, done before the transaction opens so the transaction never
 * takes a second connection (QUA-633).
 */
export type EnpHandoffPrepared = {
	/** HyperVerge logs the render would look up, fetched ahead of time. */
	kycLogs?: KycLogsSource
	/**
	 * The document's original PDF, read and repaired before the transaction opens, so the heavy
	 * parse and rewrite does not run while the appointment lock is held. Sanitizing is
	 * deterministic, so these are the bytes the transaction would have produced itself.
	 */
	original?: { fileObjectId: string; bytes: Uint8Array }
	/**
	 * The file cannot be sealed (over a cap, encrypted, unreadable). Thrown by the caller before
	 * any lock is taken, so a refused file never queues behind or in front of another document.
	 */
	refusal?: Error
	/**
	 * DER CRLs to embed in the sealed package's validation store (PAdES B-LT).
	 *
	 * Prepared here rather than during the seal for the same reason as the rest
	 * of this type: building the CRL reads the database, and the signing
	 * transaction must not take a second pool connection while it holds the
	 * ceremony lock. Absent when no timestamp authority is configured.
	 */
	ltvCrls?: Uint8Array[]
	/**
	 * Why revocation material is missing. Set when the CRL step failed before
	 * the lock. The archiver copies it into `padesNotes` and stops at B-T.
	 */
	ltvRevocationNote?: string
}

/** What a seal reports back: the frame parts the sealed package went out without (QUA-630). */
export type EnpHandoffResult = { frameSkips: FrameSkipReport[] }

export type QsignEnpHandoff = {
	/**
	 * Optional. Called before the notary completion transaction opens, with no locks held. Its
	 * result arrives on `ctx.prepared`. It must not throw: a failure means "nothing prepared".
	 */
	prepare?(scope: SigningScope): Promise<EnpHandoffPrepared | undefined>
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
	/**
	 * Throws the 400 "Set the ENP signing location" when the invite round that follows a
	 * signer's Complete would. Called before the signing transaction (QUA-659).
	 */
	assertEnpLocationReadyForInvites?(projectId: string): Promise<void>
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

/**
 * Live force-out after a signer's email is corrected (QUA-712).
 *
 * QUA-711 already revokes server access, so the old recipient's next call is
 * refused. This is the push that does not wait for that next call: an open
 * ceremony tab is told to drop the document instead of keeping a rendered PDF
 * and cached fields on screen.
 *
 * Emitted after the reassignment commits, never inside the transaction, and
 * carries no invite secret. Best effort: a missed socket still lands on the
 * refused refetch.
 */
export const QSIGN_SIGNER_ACCESS_REVOKED = Symbol("QSIGN_SIGNER_ACCESS_REVOKED")

export type QsignSignerAccessRevokedNotifier = {
	emitSignerAccessRevoked(args: {
		/** The account that lost access. Only this user's room is told to leave. */
		revokedUserId: string
		recipientId: string
		quicksignProjectId: string
		appointmentId: string | null
		accessGeneration: number
	}): Promise<void>
}

/**
 * IEN notarial attestation before a meeting party signs in qsign (parity with the
 * legacy DocOnChain / DocuSign sign-link mint path).
 */
export const QSIGN_ATTESTATION = Symbol("QSIGN_ATTESTATION")

export type QsignAttestationGate = {
	assertBeforeMeetingSign(args: {
		appointmentId: string
		documentFileObjectId: string
		signerUserId: string
	}): Promise<void>
	/**
	 * Persist the caller's notarial attestation when required and still missing.
	 * Used after electronic signing assent so a lobby/sessionStorage-only ack cannot
	 * leave signing blocked with "Acknowledge the notarial certification…".
	 */
	ensureRecordedForMeetingSign?(args: {
		appointmentId: string
		documentFileObjectId: string
		signerUserId: string
	}): Promise<void>
	/**
	 * The QuickSign-project copy (pre-signed IEN documents are signed and sealed there):
	 * the appointment's ENP owes the same certification as on the meeting copy.
	 */
	assertBeforeQuicksignSign?(args: {
		quicksignProjectId: string
		signerUserId: string
	}): Promise<void>
}
