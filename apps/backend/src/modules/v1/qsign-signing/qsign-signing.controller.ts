import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { publicAppUrl } from "@/config/env.config"

import { signerInviteUrl } from "./lib/signer-invite-url"
import { QsignSavedSignatureService } from "./qsign-saved-signature.service"
import { QsignSigningService } from "./qsign-signing.service"
import { SignerEmailCorrectionNoticesService } from "./signer-email-correction-notices.service"

function resolveUserId(context: unknown, session: UserSession, req: Request): string {
	const qlegal =
		(context as { qlegal?: QlegalSessionContext | null }).qlegal ?? req.qlegalSessionContext ?? null
	const sessionUserId = session.user?.id ?? null
	if (qlegal?.userId) {
		if (sessionUserId && sessionUserId !== qlegal.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Session context does not match authenticated user",
			})
		}
		return qlegal.userId
	}
	if (!sessionUserId) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}
	return sessionUserId
}

function resolveSessionId(context: unknown, session: UserSession, req: Request): string | null {
	const qlegal =
		(context as { qlegal?: QlegalSessionContext | null }).qlegal ?? req.qlegalSessionContext ?? null
	return qlegal?.sessionId ?? session.session?.id ?? null
}

@Controller()
export class QsignSigningController {
	constructor(
		private readonly qsignSigningService: QsignSigningService,
		private readonly savedSignatureService: QsignSavedSignatureService,
		private readonly notices: SignerEmailCorrectionNoticesService
	) {}

	/**
	 * Correct one unsigned signer's email (QUA-713).
	 *
	 * Authorization is the domain's, not a second copy of it: the service checks
	 * owning ENP or assigned secretary under the same row locks that do the
	 * revocation, so this cannot drift from the transaction's own rule. An
	 * unauthenticated call never reaches it — `resolveUserId` raises 401 first.
	 *
	 * The reply carries the fresh invite link, which holds the new secret. It
	 * goes to the actor who made the correction and is never logged; delivery to
	 * the signer is FEAT-007's job.
	 */
	@Implement(v1.qsignSigning.reassignSignerEmail)
	reassignSignerEmail(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.reassignSignerEmail).handler(async ({ input, context }) => {
			const result = await this.qsignSigningService.reassignSignerEmail(
				{
					quicksignProjectId: input.quicksignProjectId,
					recipientId: input.recipientId,
					newEmail: input.newEmail,
					reason: input.reason ?? null,
				},
				resolveUserId(context, session, req)
			)
			const inviteUrl = signerInviteUrl({
				appBaseUrl: publicAppUrl(),
				appointmentId: result.appointmentId,
				quicksignProjectId: input.quicksignProjectId,
				documentFileObjectId: result.documentFileObjectId,
				recipientId: result.recipientId,
				inviteToken: result.inviteToken,
			})
			// After the commit, and never a reason to undo it: access is already
			// revoked, so a mail outage must not put the mistyped address back on the
			// document (QUA-715). The reply says whether the notices went out so the
			// ENP can resend rather than silently assuming delivery.
			const noticesSent = await this.notices.sendSignerEmailCorrectionNotices({
				oldEmail: result.oldEmail,
				newEmail: result.newEmail,
				recipientName: result.recipientName,
				enpName: result.enpName,
				documentTitle: result.documentTitle,
				inviteUrl,
			})
			return {
				recipientId: result.recipientId,
				oldEmail: result.oldEmail,
				newEmail: result.newEmail,
				accessGeneration: result.accessGeneration,
				inviteUrl,
				noticesSent,
			}
		})
	}

	@Implement(v1.qsignSigning.getSavedSignatures)
	getSavedSignatures(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.getSavedSignatures).handler(async ({ context }) => {
			return this.savedSignatureService.getSavedSignatures(resolveUserId(context, session, req))
		})
	}

	@Implement(v1.qsignSigning.saveSavedSignature)
	saveSavedSignature(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.saveSavedSignature).handler(async ({ input, context }) => {
			return this.savedSignatureService.saveSavedSignature(
				resolveUserId(context, session, req),
				input
			)
		})
	}

	@Implement(v1.qsignSigning.deleteSavedSignature)
	deleteSavedSignature(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.deleteSavedSignature).handler(async ({ input, context }) => {
			return this.savedSignatureService.deleteSavedSignature(
				resolveUserId(context, session, req),
				input
			)
		})
	}

	@Implement(v1.qsignSigning.getSigningDocument)
	getSigningDocument(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.getSigningDocument).handler(async ({ input, context }) => {
			return this.qsignSigningService.getSigningDocument(
				resolveUserId(context, session, req),
				input
			)
		})
	}

	@Implement(v1.qsignSigning.getNotarialBackdrop)
	getNotarialBackdrop(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.getNotarialBackdrop).handler(async ({ input, context }) => {
			return this.qsignSigningService.getNotarialBackdrop(
				resolveUserId(context, session, req),
				input
			)
		})
	}

	@Implement(v1.qsignSigning.listSigningFields)
	listSigningFields(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.listSigningFields).handler(async ({ input, context }) => {
			return this.qsignSigningService.listSigningFields(resolveUserId(context, session, req), input)
		})
	}

	@Implement(v1.qsignSigning.getFieldPlacementStatus)
	getFieldPlacementStatus(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.getFieldPlacementStatus).handler(
			async ({ input, context }) => {
				return this.qsignSigningService.getFieldPlacementStatus(
					resolveUserId(context, session, req),
					input
				)
			}
		)
	}

	@Implement(v1.qsignSigning.completeFieldPlacement)
	completeFieldPlacement(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.completeFieldPlacement).handler(async ({ input, context }) =>
			this.qsignSigningService.completeFieldPlacement(resolveUserId(context, session, req), input)
		)
	}

	@Implement(v1.qsignSigning.confirmSigningFields)
	confirmSigningFields(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.confirmSigningFields).handler(async ({ input, context }) => {
			return this.qsignSigningService.confirmSigningFields(
				resolveUserId(context, session, req),
				input
			)
		})
	}

	@Implement(v1.qsignSigning.replaceSigningFields)
	replaceSigningFields(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.replaceSigningFields).handler(async ({ input, context }) => {
			return this.qsignSigningService.replaceSigningFields(
				resolveUserId(context, session, req),
				input.scope,
				input.fields
			)
		})
	}

	@Implement(v1.qsignSigning.acceptSigningAssent)
	acceptSigningAssent(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.acceptSigningAssent).handler(async ({ input, context }) => {
			return this.qsignSigningService.acceptSigningAssent(
				resolveUserId(context, session, req),
				input
			)
		})
	}

	@Implement(v1.qsignSigning.signSigningField)
	signSigningField(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.signSigningField).handler(async ({ input, context }) => {
			return this.qsignSigningService.signSigningField(
				resolveUserId(context, session, req),
				input,
				undefined,
				req
			)
		})
	}

	@Implement(v1.qsignSigning.rotateSigningField)
	rotateSigningField(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.rotateSigningField).handler(async ({ input, context }) => {
			return this.qsignSigningService.rotateSigningField(
				resolveUserId(context, session, req),
				input
			)
		})
	}

	@Implement(v1.qsignSigning.signAllSigningFields)
	signAllSigningFields(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.signAllSigningFields).handler(async ({ input, context }) => {
			return this.qsignSigningService.signAllSigningFields(
				resolveUserId(context, session, req),
				resolveSessionId(context, session, req),
				input,
				undefined,
				req
			)
		})
	}

	@Implement(v1.qsignSigning.autoFillSigningFields)
	autoFillSigningFields(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.autoFillSigningFields).handler(async ({ input, context }) => {
			return this.qsignSigningService.autoFillSigningFields(
				resolveUserId(context, session, req),
				input,
				undefined,
				req
			)
		})
	}

	@Implement(v1.qsignSigning.clearSigningField)
	clearSigningField(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.clearSigningField).handler(async ({ input, context }) => {
			return this.qsignSigningService.clearSigningField(resolveUserId(context, session, req), input)
		})
	}

	@Implement(v1.qsignSigning.completeSigning)
	completeSigning(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.completeSigning).handler(async ({ input, context }) => {
			return this.qsignSigningService.completeSigning(
				resolveUserId(context, session, req),
				resolveSessionId(context, session, req),
				input,
				undefined,
				req
			)
		})
	}

	@Implement(v1.qsignSigning.declineSigning)
	declineSigning(@Session() session: UserSession, @Req() req: Request) {
		return implement(v1.qsignSigning.declineSigning).handler(async ({ input, context }) => {
			return this.qsignSigningService.declineSigning(resolveUserId(context, session, req), input)
		})
	}
}
