import { Injectable, Logger } from "@nestjs/common"

import { currentBrandOrNull } from "@/common/brand/brand-context"
import { env } from "@/config/env.config"

import {
	transactionalSubject,
	type EmailAdapter,
	type EmailAttachment,
	type TransactionalEmailTemplate,
} from "./email-adapter"
import { renderTransactionalEmail } from "./transactional-templates"

/**
 * `"Name" <address>` with the brand's name in front of the verified sender (`SET-3`).
 *
 * The address must stay whatever Resend has verified; only the display name changes, and
 * only when a caller knows which brand the message is for.
 */
function brandedFrom(from: string, fromName?: string): string {
	// The caller's brand, else the request's: only the welcome ever passed one, so every
	// other NotarioPH mail arrived from "Quanby Legal" (`SET-3`).
	const name = fromName?.trim() || currentBrandOrNull()?.emailFromName
	if (!name) return from
	const address = from.match(/<([^>]+)>/)?.[1]?.trim() ?? from.trim()
	return `"${name}" <${address}>`
}

@Injectable()
export class ResendEmailAdapter implements EmailAdapter {
	private readonly log = new Logger(ResendEmailAdapter.name)

	/**
	 * Verified sender for this Resend account.
	 *
	 * There is deliberately no fallback. Resend's shared `onboarding@resend.dev` sandbox sender
	 * only delivers to the Resend account owner's own address, so defaulting to it silently
	 * breaks every other recipient — which is exactly the outage this guard exists to prevent.
	 */
	private fromAddress(): string {
		const from = env.RESEND_FROM_EMAIL?.trim()
		if (!from) {
			throw new Error(
				"RESEND_FROM_EMAIL is not set. Set it to a sender on a Resend-verified domain, " +
					'for example "Quanby Legal <noreply@quanbyit.com>".'
			)
		}
		return from
	}

	async sendTransactional(
		to: string,
		template: TransactionalEmailTemplate,
		vars: Record<string, string>,
		opts?: { attachments?: EmailAttachment[]; fromName?: string }
	) {
		const key = env.RESEND_API_KEY
		if (!key) {
			this.log.warn("RESEND_API_KEY missing; skipping transactional email")
			return
		}
		// The verified sender stays; only the name in front of it is the brand's (`SET-3`).
		const from = brandedFrom(this.fromAddress(), opts?.fromName)
		const rendered = renderTransactionalEmail(template, vars, {
			subjectFallback: transactionalSubject(template),
		})
		const res = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
			body: JSON.stringify({
				from,
				to: [to],
				subject: rendered.subject,
				text: rendered.text,
				...(rendered.html ? { html: rendered.html } : {}),
				...(opts?.attachments?.length
					? {
							attachments: opts.attachments.map(a => ({
								filename: a.filename,
								content: a.content.toString("base64"),
								// Resend infers from the extension; set it explicitly so a calendar
								// file is not delivered as application/octet-stream.
								...(a.contentType ? { content_type: a.contentType } : {}),
							})),
						}
					: {}),
			}),
		})
		if (!res.ok) {
			const t = await res.text()
			this.log.error(`Resend error ${res.status}: ${t}`)
			throw new Error(`Resend transactional email failed with status ${res.status}`)
		}
	}

	async sendQuicksignSessionInvite(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliverHtmlInvite(to, payload, "QuickSign invite")
	}

	async sendSignerEmailCorrectionNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliverHtmlInvite(to, payload, "Signer email correction notice")
	}

	async sendEnbSigningInvite(to: string, payload: { subject: string; html: string; text: string }) {
		await this.deliverHtmlInvite(to, payload, "ENB signing invite")
	}

	private async deliverHtmlInvite(
		to: string,
		payload: { subject: string; html: string; text: string },
		label: string
	) {
		const key = env.RESEND_API_KEY
		if (!key) {
			this.log.warn(`RESEND_API_KEY missing; skipping ${label} email`)
			return
		}
		const from = this.fromAddress()
		const res = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
			body: JSON.stringify({
				from,
				to: [to],
				subject: payload.subject,
				html: payload.html,
				text: payload.text,
			}),
		})
		if (!res.ok) {
			const t = await res.text()
			this.log.error(`Resend ${label} error ${res.status}: ${t}`)
			throw new Error(`Resend ${label} failed with status ${res.status}`)
		}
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
		const key = env.RESEND_API_KEY
		if (!key) {
			this.log.warn("RESEND_API_KEY missing; skipping notarized PDF email")
			return
		}
		const from = this.fromAddress()
		const replyTo = payload.replyTo?.trim()
		const res = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
			body: JSON.stringify({
				from,
				to: [to],
				subject: payload.subject,
				html: payload.html,
				text: payload.text,
				...(replyTo ? { reply_to: replyTo } : {}),
				attachments: [
					{
						filename: payload.filename,
						content: payload.pdf.toString("base64"),
					},
				],
			}),
		})
		if (!res.ok) {
			const t = await res.text()
			this.log.error(`Resend notarized PDF email error ${res.status}: ${t}`)
			throw new Error(`Resend notarized PDF email failed with status ${res.status}`)
		}
	}

	async sendNotarizedRevisionNotice(
		to: string,
		payload: { subject: string; html: string; text: string; filename: string; pdf: Buffer }
	) {
		await this.sendNotarizedPdfDelivery(to, payload)
	}

	async sendDocumentPasswordNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliverHtmlInvite(to, payload, "Document password notice")
	}

	async sendDocumentVerificationNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliverHtmlInvite(to, payload, "Document verification notice")
	}

	async sendSecurityAlert(to: string, payload: { subject: string; text: string }) {
		await this.deliverHtmlInvite(
			to,
			{ ...payload, html: `<p>${payload.text}</p>` },
			"security alert"
		)
	}
}
