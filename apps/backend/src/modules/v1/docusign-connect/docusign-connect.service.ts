import { Injectable, Logger, UnauthorizedException } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { quicksignProjects } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import {
	isActionableDocusignEvent,
	parseDocusignConnectDelivery,
} from "@/services/docusign/lib/connect-payload"
import { isValidDocusignConnectSignature } from "@/services/docusign/lib/connect-signature"

import { MeetingSignersService } from "../sessions/meeting-signers.service"

/**
 * Receive DocuSign Connect deliveries (DS-HOOK-1 / F-10).
 *
 * Nothing told QLegal when a party signed. Signature state advanced only when
 * the meeting screen polled, so an ENP watched "waiting on others" until a poll
 * happened to land. This is the other half: DocuSign tells us, and the existing
 * sync runs immediately.
 *
 * A delivery is treated as a *signal*, never as evidence. The body is not read
 * for who signed — acting on that would mean a notarial act was recorded because
 * a payload said so. The envelope id is taken, and state is then re-read from
 * DocuSign through the same path polling uses, which is already known correct.
 * That also makes the handler naturally idempotent: replays and out-of-order
 * deliveries converge on whatever DocuSign currently reports.
 */
@Injectable()
export class DocusignConnectService {
	private readonly log = new Logger(DocusignConnectService.name)

	constructor(private readonly meetingSigners: MeetingSignersService) {}

	isConfigured(): boolean {
		return Boolean(env.DOCUSIGN_CONNECT_SECRET?.trim())
	}

	assertValidSignature(headers: Record<string, unknown>, rawBody: Buffer): void {
		const secret = env.DOCUSIGN_CONNECT_SECRET?.trim()
		if (!secret) {
			// Fail closed. An unconfigured secret must never mean "accept anything".
			throw new UnauthorizedException("DocuSign Connect is not configured")
		}
		if (!isValidDocusignConnectSignature({ secret, rawBody, headers })) {
			throw new UnauthorizedException("Invalid DocuSign Connect signature")
		}
	}

	/**
	 * Apply a verified delivery. Unknown envelopes and uninteresting events are
	 * acknowledged rather than treated as errors: DocuSign delivers events we did
	 * not subscribe to, and other integrations may share the account.
	 */
	async handleVerifiedDelivery(json: unknown): Promise<void> {
		const delivery = parseDocusignConnectDelivery(json)
		if (!delivery) return
		if (!isActionableDocusignEvent(delivery.event)) return

		const [project] = await db
			.select({
				appointmentId: quicksignProjects.appointmentId,
				enpUserId: quicksignProjects.enpUserId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.doconchainProjectUuid, delivery.envelopeId))
			.limit(1)

		if (!project?.appointmentId || !project.enpUserId) {
			this.log.debug(
				`DocuSign Connect: envelope …${delivery.envelopeId.slice(-12)} is not one of ours; ignored`
			)
			return
		}

		await this.meetingSigners.refreshMeetingSignaturesFromProvider(
			project.appointmentId,
			project.enpUserId
		)
		this.log.log(
			`DocuSign Connect: ${delivery.event ?? "event"} applied for envelope …${delivery.envelopeId.slice(-12)}`
		)
	}
}
