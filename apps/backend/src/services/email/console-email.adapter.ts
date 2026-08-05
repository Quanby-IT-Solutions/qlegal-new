import { Injectable, Logger } from "@nestjs/common"

import { env } from "@/config/env.config"

import type { EmailAdapter, TransactionalEmailTemplate } from "./email-adapter"

@Injectable()
export class ConsoleEmailAdapter implements EmailAdapter {
	private readonly log = new Logger(ConsoleEmailAdapter.name)

	async sendTransactional(
		to: string,
		template: TransactionalEmailTemplate,
		vars: Record<string, string>
	) {
		if (env.NODE_ENV === "production") {
			throw new Error(
				"Email provider is not configured (console adapter). Set RESEND_API_KEY or SMTP credentials."
			)
		}
		this.log.log(`[email:${template}] to=${to} ${JSON.stringify(vars)}`)
	}

	async sendQuicksignSessionInvite(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		this.log.log(`[email:quicksign_session_invite] to=${to} subject=${payload.subject}`)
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
		}
	) {
		this.log.log(
			`[email:notarized_pdf] to=${to} subject=${payload.subject} attachment=${payload.filename} (${payload.pdf.length} bytes)`
		)
	}

	async sendDocumentPasswordNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		this.log.log(`[email:document_password] to=${to} subject=${payload.subject}`)
		this.log.debug(payload.text)
	}
}
