import { Inject, Injectable, Logger } from "@nestjs/common"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import {
	buildCorrectedSignerInviteEmail,
	buildWithdrawnSignerNoticeEmail,
} from "@/services/email/signer-email-correction-emails"

import { redactInviteUrl } from "./lib/signer-invite-url"

/**
 * The mail that follows a signer email correction (QUA-715).
 *
 * Both notices are sent after the reassignment has committed. Delivery failure
 * is reported, never thrown: the correction already revoked the old
 * recipient's access, and rolling that back because a mail server was down
 * would put the mistyped address back on a live document. The caller tells the
 * ENP whether the notices went out so they can resend.
 */
@Injectable()
export class SignerEmailCorrectionNoticesService {
	private readonly log = new Logger(SignerEmailCorrectionNoticesService.name)

	constructor(@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter) {}

	/** True when both notices were accepted by the mail transport. */
	async sendSignerEmailCorrectionNotices(args: {
		oldEmail: string
		newEmail: string
		recipientName: string
		enpName: string
		documentTitle: string
		/** Carries the fresh invite secret: it goes in the mail body and nowhere else. */
		inviteUrl: string
	}): Promise<boolean> {
		const invite = buildCorrectedSignerInviteEmail({
			recipientName: args.recipientName,
			enpName: args.enpName,
			documentTitle: args.documentTitle,
			signDocumentUrl: args.inviteUrl,
		})
		const withdrawal = buildWithdrawnSignerNoticeEmail({
			recipientName: args.recipientName,
			enpName: args.enpName,
			documentTitle: args.documentTitle,
		})

		// Settled, not raced: one address failing must not skip the other. The new
		// signer needs their link, and the mistyped address needs to be told to stop.
		const results = await Promise.allSettled([
			this.email.sendSignerEmailCorrectionNotice(args.newEmail, invite),
			this.email.sendSignerEmailCorrectionNotice(args.oldEmail, withdrawal),
		])
		const failed = results.filter(result => result.status === "rejected")
		for (const failure of failed) {
			this.log.error(
				`Signer email correction notice failed after the correction committed: ${
					failure.reason instanceof Error ? failure.reason.message : String(failure.reason)
				}`
			)
		}
		if (failed.length === 0) {
			this.log.log(
				`Signer email correction notices sent for ${redactInviteUrl(args.inviteUrl)}`
			)
		}
		return failed.length === 0
	}
}
