import { Injectable, Logger } from "@nestjs/common"

import type { EmailAdapter, EmailAttachment, TransactionalEmailTemplate } from "./email-adapter"

@Injectable()
export class ConsoleEmailAdapter implements EmailAdapter {
	private readonly log = new Logger(ConsoleEmailAdapter.name)

	async sendTransactional(
		to: string,
		template: TransactionalEmailTemplate,
		vars: Record<string, string>,
		opts?: { attachments?: EmailAttachment[]; fromName?: string }
	) {
		const attached = opts?.attachments?.length
			? ` attachments=${opts.attachments.map(a => a.filename).join(",")}`
			: ""
		this.log.log(`[email:${template}] to=${to} ${JSON.stringify(vars)}${attached}`)
	}

	async sendQuicksignSessionInvite(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		this.log.log(`[email:quicksign_session_invite] to=${to} subject=${payload.subject}`)
		this.log.debug(payload.text)
	}

	async sendSignerEmailCorrectionNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		this.log.log(`[email:signer_email_correction] to=${to} subject=${payload.subject}`)
		this.log.debug(payload.text)
	}

	async sendEnbSigningInvite(to: string, payload: { subject: string; html: string; text: string }) {
		this.log.log(`[email:enb_signing_invite] to=${to} subject=${payload.subject}`)
		this.log.debug(payload.text)
	}

	async sendNotarizedPdfDelivery(
		to: string,
		payload: {
			subject: string
			html: string
			text: string
			filename: string
			pdf: Buffer
			replyTo?: string
		}
	) {
		const replyTo = payload.replyTo?.trim()
		this.log.log(
			`[email:notarized_pdf] to=${to} subject=${payload.subject} attachment=${payload.filename} (${payload.pdf.length} bytes)${replyTo ? ` replyTo=${replyTo}` : ""}`
		)
	}

	async sendNotarizedRevisionNotice(
		to: string,
		payload: { subject: string; html: string; text: string; filename: string; pdf: Buffer }
	) {
		this.log.log(
			`[email:notarized_revision] to=${to} subject=${payload.subject} attachment=${payload.filename} (${payload.pdf.length} bytes)`
		)
	}

	async sendDocumentPasswordNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		this.log.log(`[email:document_password] to=${to} subject=${payload.subject}`)
		this.log.debug(payload.text)
	}

	async sendDocumentVerificationNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		this.log.log(`[email:document_verification] to=${to} subject=${payload.subject}`)
		this.log.debug(payload.text)
	}

	async sendSecurityAlert(to: string, payload: { subject: string; text: string }) {
		this.log.warn(`[email:security_alert] to=${to} subject=${payload.subject}`)
		this.log.debug(payload.text)
	}
}
