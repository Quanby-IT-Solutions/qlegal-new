import { Injectable, Logger } from "@nestjs/common"
import nodemailer from "nodemailer"
import type Mail from "nodemailer/lib/mailer"

import { currentBrandOrNull } from "@/common/brand/brand-context"
import { env } from "@/config/env.config"

import {
	transactionalSubject,
	type EmailAdapter,
	type EmailAttachment,
	type TransactionalEmailTemplate,
} from "./email-adapter"
import { isSmtpEmailConfigured, smtpPassword } from "./smtp-config"
import { renderTransactionalEmail } from "./transactional-templates"

@Injectable()
export class SmtpEmailAdapter implements EmailAdapter {
	private readonly log = new Logger(SmtpEmailAdapter.name)
	private transporter: Mail | null = null

	private getTransporter(): Mail {
		if (this.transporter) return this.transporter

		const pass = smtpPassword()
		this.transporter = nodemailer.createTransport({
			host: env.EMAIL_HOST!.trim(),
			port: env.EMAIL_PORT ?? 587,
			secure: false,
			auth: {
				user: env.EMAIL_USER!.trim(),
				pass,
			},
		})
		return this.transporter
	}

	private formatFrom(fromName?: string): string {
		// **The brand of the message, then the request's, then the env** (`SET-3`).
		//
		// Reported from a NotarioPH inbox: the login-code mail read correctly and arrived
		// from "Quanby Legal". Only the welcome passed a name, so every other send fell
		// through to a single process-wide env value — the one thing in the message a reader
		// sees before opening it. Inside a request the brand is already known; a caller that
		// states one still wins, and the env is what is left outside a request.
		const name =
			fromName?.trim() ||
			currentBrandOrNull()?.emailFromName ||
			env.EMAIL_FROM_NAME?.trim() ||
			"Quanby Legal"
		const isGmail = env.EMAIL_HOST?.toLowerCase().includes("gmail") ?? false
		// Gmail app passwords require the authenticated mailbox as From.
		const address = isGmail
			? env.EMAIL_USER?.trim() || env.EMAIL_FROM?.trim() || "noreply@localhost"
			: env.EMAIL_FROM?.trim() || env.EMAIL_USER?.trim() || "noreply@localhost"
		return `"${name}" <${address}>`
	}

	private async deliver(
		to: string,
		subject: string,
		text: string,
		opts?: {
			html?: string
			attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>
			fromName?: string
			replyTo?: string
		}
	) {
		if (!isSmtpEmailConfigured()) {
			this.log.warn(`SMTP not configured; skipping email to ${to}`)
			return
		}

		try {
			const replyTo = opts?.replyTo?.trim()
			const info = await this.getTransporter().sendMail({
				from: this.formatFrom(opts?.fromName),
				to,
				subject,
				text,
				...(replyTo ? { replyTo } : {}),
				...(opts?.html ? { html: opts.html } : {}),
				...(opts?.attachments?.length ? { attachments: opts.attachments } : {}),
			})
			this.log.log(`Email sent to ${to} — ${subject} (${info.messageId ?? "ok"})`)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(`SMTP failed for ${to}: ${msg}`)
			throw e
		}
	}

	async sendTransactional(
		to: string,
		template: TransactionalEmailTemplate,
		vars: Record<string, string>,
		opts?: { attachments?: EmailAttachment[]; fromName?: string }
	) {
		const rendered = renderTransactionalEmail(template, vars, {
			subjectFallback: transactionalSubject(template),
		})
		await this.deliver(to, rendered.subject, rendered.text, {
			...(rendered.html ? { html: rendered.html } : {}),
			...(opts?.attachments?.length ? { attachments: opts.attachments } : {}),
			...(opts?.fromName ? { fromName: opts.fromName } : {}),
		})
	}

	async sendQuicksignSessionInvite(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliver(to, payload.subject, payload.text, { html: payload.html })
	}

	async sendSignerEmailCorrectionNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliver(to, payload.subject, payload.text, { html: payload.html })
	}

	async sendEnbSigningInvite(to: string, payload: { subject: string; html: string; text: string }) {
		await this.deliver(to, payload.subject, payload.text, { html: payload.html })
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
		await this.deliver(to, payload.subject, payload.text, {
			html: payload.html,
			replyTo: payload.replyTo,
			attachments: [
				{
					filename: payload.filename,
					content: payload.pdf,
					contentType: "application/pdf",
				},
			],
		})
	}

	async sendNotarizedRevisionNotice(
		to: string,
		payload: { subject: string; html: string; text: string; filename: string; pdf: Buffer }
	) {
		await this.deliver(to, payload.subject, payload.text, {
			html: payload.html,
			attachments: [
				{ filename: payload.filename, content: payload.pdf, contentType: "application/pdf" },
			],
		})
	}

	async sendDocumentPasswordNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliver(to, payload.subject, payload.text, { html: payload.html })
	}

	async sendDocumentVerificationNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliver(to, payload.subject, payload.text, { html: payload.html })
	}

	async sendSecurityAlert(to: string, payload: { subject: string; text: string }) {
		await this.deliver(to, payload.subject, payload.text)
	}
}
