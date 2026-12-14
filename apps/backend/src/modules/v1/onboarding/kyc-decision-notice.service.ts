import { Inject, Injectable, Logger } from "@nestjs/common"
import { and, eq, isNull } from "drizzle-orm"

import {
	identitySupportTicketUrl,
	kycDeclinedCustomerMessage,
	kycUnderReviewCustomerMessage,
	type KycClientReasonCode,
} from "@repo/contracts"
import { hypervergeTransactions, users } from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"

/**
 * One email per transaction, claimed in Postgres after the decision commits.
 * The send itself does not block the webhook.
 */
@Injectable()
export class KycDecisionNoticeService {
	private readonly log = new Logger(KycDecisionNoticeService.name)

	constructor(@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter) {}

	async notifyAfterCommit(input: {
		txnId: string
		userId: string
		kind: "declined" | "under_review"
		reasonCode: KycClientReasonCode | null
		reference: string | null
	}): Promise<void> {
		const claimed = await this.claim(input.txnId, input.kind)
		if (!claimed) return
		const [user] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, input.userId))
			.limit(1)
		const to = user?.email?.trim()
		if (!to) return
		const link = identitySupportTicketUrl({
			reference: input.reference,
			reasonCode: input.reasonCode,
		})
		const body =
			input.kind === "under_review"
				? kycUnderReviewCustomerMessage(link)
				: kycDeclinedCustomerMessage(input.reasonCode ?? "other", link)
		void this.email
			.sendTransactional(to, input.kind === "under_review" ? "kyc_under_review" : "kyc_declined", {
				name: user?.name ?? "",
				body,
				ticketUrl: link,
			})
			.catch((error: unknown) => {
				this.log.warn(
					`KYC ${input.kind} email failed for ${input.reference ?? input.txnId}: ${error instanceof Error ? error.message : String(error)}`
				)
			})
	}

	/** Atomic claim. A second caller sees the timestamp and does not send. */
	private async claim(txnId: string, kind: "declined" | "under_review"): Promise<boolean> {
		const now = new Date()
		const column =
			kind === "declined"
				? hypervergeTransactions.kycDeclinedNotifiedAt
				: hypervergeTransactions.kycUnderReviewNotifiedAt
		const updated = await db
			.update(hypervergeTransactions)
			.set(
				kind === "declined"
					? { kycDeclinedNotifiedAt: now, updatedAt: now }
					: { kycUnderReviewNotifiedAt: now, updatedAt: now }
			)
			.where(and(eq(hypervergeTransactions.id, txnId), isNull(column)))
			.returning({ id: hypervergeTransactions.id })
		return updated.length > 0
	}
}
