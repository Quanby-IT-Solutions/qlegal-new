import { ForbiddenException, HttpException } from "@nestjs/common"
import type { Request } from "express"

import type { QsignDocumentAccessRow } from "./qsign-document-access.lookup"
import {
	recordQsignVerificationEvent,
	type QsignVerificationChannel,
	type QsignVerifierIdentity,
} from "./record-qsign-verification-event"
import { effectiveVerifierView } from "./verifier-view-setting"

export const VERIFIER_VIEW_DISABLED =
	"The principal has not allowed others to open this document right now. The verified record still confirms the notarization."

export function verifierViewDisabledError(): HttpException {
	return new ForbiddenException({
		message: VERIFIER_VIEW_DISABLED,
		error: { code: "VERIFIER_VIEW_DISABLED", message: VERIFIER_VIEW_DISABLED },
	})
}

/**
 * The principal's "who can view" setting, applied to the Tier 2 email-code path only (send,
 * verify, and every read on a verifier token). The document password and the parties'
 * sign-in are never gated by it. A refusal is logged as `access_denied` in the trail.
 */
export async function assertVerifierPathOpen(input: {
	access: QsignDocumentAccessRow
	sessionId: string
	channel: QsignVerificationChannel
	req: Request
	verifier: QsignVerifierIdentity | null
	step: "send" | "resend" | "verify" | "read"
	requestId?: string | null
	now?: Date
}): Promise<void> {
	const now = input.now ?? new Date()
	const view = effectiveVerifierView(input.access, now)
	if (view.allowed) return
	await recordQsignVerificationEvent({
		sessionId: input.sessionId,
		access: input.access,
		scannedCode: input.access.verificationCode,
		event: "access_denied",
		channel: input.channel,
		req: input.req,
		verifier: input.verifier,
		metadata: {
			reason: "view_setting",
			mode: view.mode,
			expiresAt: view.expiresAt,
			step: input.step,
			requestId: input.requestId ?? null,
		},
		now,
	})
	throw verifierViewDisabledError()
}
